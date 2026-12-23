/**
 * Server side of `/internal/status-ops`: access check, data loading and the one action
 * every ops page posts to.
 */
import { data, redirect } from "react-router";

import { formatDateTimeMediumUtc } from "~/lib/format-datetime";
import { isMongoConfigured } from "~/lib/mongodb.server";
import { resolvePortalSessionForRequest } from "~/lib/portal-account.server";
import { isStatusAdminEmail, statusAdminConfigured } from "~/lib/status-admin.server";
import { getRecentStatusIncidentsByTarget } from "~/lib/status-history.server";
import { groupConsecutiveStatusIncidents } from "~/lib/status-incident-grouping";
import {
  deleteMaintenanceWindowById,
  insertMaintenanceWindow,
  isValidMaintenanceId,
  listMaintenanceWindowsForAdmin,
} from "~/lib/status-maintenance-db.server";
import {
  INCIDENT_REPORT_FIELDS,
  MANUAL_INCIDENT_SEVERITIES,
  isManualIncidentImpact,
  type IncidentReportText,
  type ManualIncidentImpact,
  type ManualIncidentSeverity,
} from "~/lib/status-manual-incidents";
import {
  archiveManualIncidentById,
  deleteIncidentReport,
  editManualIncident,
  insertManualIncident,
  insertManualIncidentWithTimeline,
  listManualIncidentsForAdmin,
  restoreManualIncidentById,
  saveIncidentReport,
  updateManualIncident,
  type ManualIncidentRow,
  type ManualIncidentUpdateRow,
} from "~/lib/status-manual-incidents.server";
import {
  notifySubscribersIncidentUpdate,
  notifySubscribersNewIncident,
  notifySubscribersNewMaintenance,
} from "~/lib/status-notify-dispatch.server";
import { getOpsNotificationEmails, isStatusEmailConfigured } from "~/lib/status-notify-email.server";
import { countVerifiedSubscribersForTopic } from "~/lib/status-notify-subscriptions.server";
import {
  OPS_BASE,
  type OpsAudience,
  type OpsIncident,
  type OpsMaintenance,
  type OpsMonitor,
  type OpsMonitorSource,
  type OpsMonitorState,
  type MonitorTestResult,
  type OpsReport,
} from "~/lib/status-ops";
import { getLatestStatusSnapshot } from "~/lib/status-snapshot.server";
import { probeStatusTarget } from "~/lib/status-probe.server";
import {
  createCustomMonitor,
  deleteCustomMonitor,
  checkMonitorUrl,
  parseMonitorExpect,
  setCustomMonitorPaused,
  updateCustomMonitor,
} from "~/lib/status-monitors-db.server";
import { getConfiguredStatusTargets, getCustomMonitorRows, getStatusTargets, refreshStatusTargets } from "~/lib/status-targets.server";
import { zonedLocalToUtcIso } from "~/lib/zoned-time";

/* ───────── Access ───────── */

export type OpsGate =
  | { mode: "disabled" }
  | { mode: "unauthenticated" }
  | { mode: "forbidden"; email: string }
  | { mode: "no_mongo"; email: string }
  | { mode: "ok"; email: string };

export async function opsGate(request: Request): Promise<OpsGate> {
  if (!statusAdminConfigured()) return { mode: "disabled" };
  const { account } = await resolvePortalSessionForRequest(request);
  const email = account?.email?.trim();
  if (!email) return { mode: "unauthenticated" };
  if (!isStatusAdminEmail(email)) return { mode: "forbidden", email };
  if (!isMongoConfigured()) return { mode: "no_mongo", email };
  await refreshStatusTargets();
  return { mode: "ok", email };
}

/**
 * Child-page loaders: run `load` only for an operator. The layout shows the reason
 * otherwise, so children just get `{ gated: true }`.
 */
export async function opsLoader<T extends object>(
  request: Request,
  load: (email: string) => Promise<T>,
): Promise<({ gated: false } & T) | { gated: true }> {
  const gate = await opsGate(request);
  if (gate.mode !== "ok") return { gated: true };
  return { gated: false, ...(await load(gate.email)) };
}

/* ───────── Data ───────── */

export function opsMonitors(): OpsMonitor[] {
  return getStatusTargets().map((t) => ({ id: t.id, name: t.name, url: t.url }));
}

/** Every monitor, paused custom ones included, with where it's defined. */
export function opsAllMonitors(): (OpsMonitor & { method: "GET" | "HEAD" | "POST"; source: OpsMonitorSource; paused: boolean })[] {
  const configured = getConfiguredStatusTargets().map((t) => ({
    id: t.id,
    name: t.name,
    url: t.url,
    method: t.method ?? ("GET" as const),
    source: t.source as OpsMonitorSource,
    paused: false,
  }));
  const taken = new Set(configured.map((t) => t.id));
  const custom = getCustomMonitorRows()
    .filter((m) => !taken.has(m.id))
    .map((m) => ({ id: m.id, name: m.name, url: m.url, method: m.method, source: "custom" as const, paused: m.paused }));
  return [...configured, ...custom];
}

export async function loadMonitorStates(
  failuresPerMonitor = 3,
): Promise<{ states: OpsMonitorState[]; checkedAtLabel: string | null }> {
  const monitors = opsAllMonitors();
  const [snapshot, failuresByTarget] = await Promise.all([
    getLatestStatusSnapshot(),
    getRecentStatusIncidentsByTarget(
      monitors.map((m) => m.id),
      200,
    ),
  ]);
  const states: OpsMonitorState[] = monitors.map((m) => {
    const r = snapshot?.results.find((x) => x.id === m.id);
    return {
      ...m,
      ok: r && !m.paused ? r.ok : null,
      statusCode: r?.statusCode ?? null,
      latencyMs: r?.latencyMs ?? null,
      error: r?.error ?? null,
      failures: groupConsecutiveStatusIncidents(failuresByTarget[m.id] ?? [])
        .slice(0, failuresPerMonitor)
        .map((g) => ({ startAt: g.startAt, endAt: g.endAt, rangeLabel: g.rangeLabel, summary: g.failures[0]?.summary ?? "" })),
    };
  });
  // Down first, then monitors with recent failures, then the rest (stable).
  const rank = (s: OpsMonitorState) => (s.paused ? 3 : s.ok === false ? 0 : s.failures.length ? 1 : 2);
  states.sort((a, b) => rank(a) - rank(b));
  return { states, checkedAtLabel: snapshot ? formatDateTimeMediumUtc(snapshot.checkedAt) : null };
}

export async function loadAudience(): Promise<OpsAudience> {
  const emailConfigured = isStatusEmailConfigured();
  if (!emailConfigured) return { emailConfigured, incidentSubscribers: 0, maintenanceSubscribers: 0, opsEmails: 0 };
  const [incidentSubscribers, maintenanceSubscribers] = await Promise.all([
    countVerifiedSubscribersForTopic("incidents"),
    countVerifiedSubscribersForTopic("maintenance"),
  ]);
  return { emailConfigured, incidentSubscribers, maintenanceSubscribers, opsEmails: getOpsNotificationEmails().length };
}

const label = (d: Date) => formatDateTimeMediumUtc(d.toISOString());

export function incidentRowToOps(e: ManualIncidentRow): OpsIncident {
  return {
    id: e._id.toHexString(),
    title: e.title,
    body: e.body,
    status: e.severity,
    impact: e.impact ?? null,
    createdAt: e.createdAt.toISOString(),
    createdAtLabel: label(e.createdAt),
    resolvedAt: e.resolvedAt ? e.resolvedAt.toISOString() : null,
    resolvedAtLabel: e.resolvedAt ? label(e.resolvedAt) : null,
    affectedTargetIds: e.affectedTargetIds ?? [],
    updates: (e.updates ?? []).map((u, index) => ({
      index,
      at: u.at.toISOString(),
      atLabel: label(u.at),
      from: u.fromSeverity,
      to: u.toSeverity,
      message: u.message,
    })),
    archived: Boolean(e.deletedAt),
    archivedAtLabel: e.deletedAt ? label(e.deletedAt) : null,
    editedAtLabel: e.editedAt ? label(e.editedAt) : null,
    reportState: !e.report ? "none" : e.report.publishedAt ? "published" : "draft",
  };
}

export function reportRowToOps(e: ManualIncidentRow): OpsReport | null {
  if (!e.report) return null;
  return {
    summary: e.report.summary,
    rootCause: e.report.rootCause,
    resolution: e.report.resolution,
    prevention: e.report.prevention,
    publishedAtLabel: e.report.publishedAt ? label(e.report.publishedAt) : null,
    updatedAtLabel: label(e.report.updatedAt),
  };
}

export async function loadIncidents(limit = 200): Promise<OpsIncident[]> {
  const rows = await listManualIncidentsForAdmin(limit);
  return rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).map(incidentRowToOps);
}

export async function loadMaintenance(): Promise<OpsMaintenance[]> {
  const rows = await listMaintenanceWindowsForAdmin(100);
  return rows.map((w) => ({
    id: w.id,
    title: w.title,
    summary: w.summary,
    startsAt: w.startsAt.toISOString(),
    endsAt: w.endsAt.toISOString(),
    affectedTargetIds: w.affectedTargetIds ?? [],
  }));
}

/* ───────── Action ───────── */

function fail(error: string, status = 400) {
  return data({ error }, { status });
}

/** A Danish-time picker value (`<name>Local`) → Date, or null when empty / invalid. */
function pickedTime(fd: FormData, name: string): { date: Date | null; invalid: boolean } {
  const raw = String(fd.get(`${name}Local`) ?? "").trim();
  if (!raw) return { date: null, invalid: false };
  const iso = zonedLocalToUtcIso(raw);
  return iso ? { date: new Date(iso), invalid: false } : { date: null, invalid: true };
}

function parseStatus(raw: FormDataEntryValue | null): ManualIncidentSeverity | null {
  const v = String(raw ?? "");
  return (MANUAL_INCIDENT_SEVERITIES as readonly string[]).includes(v) ? (v as ManualIncidentSeverity) : null;
}

function parseImpact(raw: FormDataEntryValue | null): ManualIncidentImpact | null {
  const v = String(raw ?? "");
  return isManualIncidentImpact(v) ? v : null;
}

const incidentUrl = (id: string, done: string) => `${OPS_BASE}/incidents/${id}?done=${done}`;

/** Every ops page exports this as its `action`. */
export async function opsAction({ request }: { request: Request }) {
  if (request.method !== "POST") return fail("Method not allowed", 405);
  const gate = await opsGate(request);
  if (gate.mode !== "ok") {
    const status = gate.mode === "disabled" ? 404 : gate.mode === "unauthenticated" ? 401 : gate.mode === "forbidden" ? 403 : 503;
    return fail("You can't make changes here. Reload the page.", status);
  }
  const { email } = gate;
  const fd = await request.formData();
  const intent = String(fd.get("intent") ?? "");
  const incidentId = String(fd.get("incidentId") ?? "").trim();
  const monitorsFrom = (field: string) => fd.getAll(field).map((x) => String(x).trim()).filter(Boolean);

  switch (intent) {
    case "create-incident": {
      const status = parseStatus(fd.get("status"));
      if (!status) return fail("Choose a status.");
      const started = pickedTime(fd, "startedAt");
      if (started.invalid) return fail("Start time is not a valid date.");
      const title = String(fd.get("title") ?? "").trim();
      const body = String(fd.get("body") ?? "");
      const affectedTargetIds = monitorsFrom("affectedTargets");
      const ins = await insertManualIncident({
        title,
        body,
        severity: status,
        impact: parseImpact(fd.get("impact")) ?? undefined,
        startedAt: started.date,
        affectedTargetIds,
        authorEmail: email,
      });
      if (!ins.ok) return fail(ins.error);
      await notifySubscribersNewIncident({ title, body, severity: status, affectedTargetIds });
      return redirect(incidentUrl(ins.id, "published"));
    }

    case "edit-incident": {
      const updateMessages: Record<number, string> = {};
      for (const [k, v] of fd.entries()) {
        const m = /^updateMessage-(\d+)$/.exec(k);
        if (m) updateMessages[Number(m[1])] = String(v);
      }
      const res = await editManualIncident({
        hexId: incidentId,
        title: String(fd.get("title") ?? ""),
        body: String(fd.get("body") ?? ""),
        impact: parseImpact(fd.get("impact")),
        affectedTargetIds: monitorsFrom("affectedTargets"),
        updateMessages,
      });
      if (!res.ok) return fail(res.error);
      return redirect(incidentUrl(incidentId, "edited"));
    }

    case "update-incident-status": {
      const status = parseStatus(fd.get("status"));
      if (!status) return fail("Choose a status.");
      const upd = await updateManualIncident({
        hexId: incidentId,
        severity: status,
        message: String(fd.get("updateMessage") ?? ""),
        authorEmail: email,
      });
      if (!upd.ok) return fail(upd.error);
      if (!upd.skipped) await notifySubscribersIncidentUpdate(upd.notify);
      return redirect(incidentUrl(incidentId, upd.skipped ? "unchanged" : "updated"));
    }

    case "archive-incident":
    case "restore-incident": {
      const archive = intent === "archive-incident";
      const ok = archive ? await archiveManualIncidentById(incidentId) : await restoreManualIncidentById(incidentId);
      if (!ok) return fail(archive ? "Could not archive (already archived or missing)." : "Could not restore (not archived or missing).");
      return redirect(incidentUrl(incidentId, archive ? "archived" : "restored"));
    }

    case "save-report": {
      const text = Object.fromEntries(INCIDENT_REPORT_FIELDS.map((f) => [f, String(fd.get(f) ?? "")])) as IncidentReportText;
      const publish = fd.get("publish") === "1";
      const res = await saveIncidentReport({ hexId: incidentId, text, publish, authorEmail: email });
      if (!res.ok) return fail(res.error);
      return redirect(incidentUrl(incidentId, publish ? "report-published" : "report-draft"));
    }

    case "delete-report": {
      if (!(await deleteIncidentReport(incidentId))) return fail("Could not delete the report (already gone?).");
      return redirect(incidentUrl(incidentId, "report-deleted"));
    }

    case "create-maintenance": {
      const id = String(fd.get("id") ?? "").trim().toLowerCase();
      const title = String(fd.get("title") ?? "").trim();
      const summary = String(fd.get("summary") ?? "").trim();
      const starts = pickedTime(fd, "startsAt");
      const ends = pickedTime(fd, "endsAt");
      if (!starts.date || !ends.date) return fail("Pick a start and an end time.");
      if (ends.date <= starts.date) return fail("The end must be after the start.");
      if (!isValidMaintenanceId(id)) return fail("ID: letters, digits and hyphens, starting with a letter or digit (max 63).");
      const affectedTargetIds = monitorsFrom("affectedTargets");
      const ins = await insertMaintenanceWindow({
        id,
        title,
        summary: summary || undefined,
        startsAt: starts.date,
        endsAt: ends.date,
        affectedTargetIds,
        createdByEmail: email,
      });
      if (!ins.ok) return fail(ins.error);
      await notifySubscribersNewMaintenance({
        title,
        summary: summary || undefined,
        startsAt: starts.date.toISOString(),
        endsAt: ends.date.toISOString(),
        affectedTargetIds,
      });
      return redirect(`${OPS_BASE}/maintenance?done=scheduled`);
    }

    case "delete-maintenance": {
      if (!(await deleteMaintenanceWindowById(String(fd.get("id") ?? "").trim()))) return fail("Could not delete maintenance window.");
      return redirect(`${OPS_BASE}/maintenance?done=deleted`);
    }

    case "test-monitor": {
      const url = checkMonitorUrl(String(fd.get("url") ?? ""));
      if (!url.ok) return data({ test: null, testError: url.error });
      const method = fd.get("method") === "HEAD" ? "HEAD" : "GET";
      const expect = parseMonitorExpect({ method, expectStatus: String(fd.get("expectStatus") ?? ""), expectBody: String(fd.get("expectBody") ?? "") });
      if (!expect.ok) return data({ test: null, testError: expect.error });
      const r = await probeStatusTarget({ id: "test", name: "test", url: url.url, method, ...(expect.expect ? { expect: expect.expect } : {}) });
      const test: MonitorTestResult = { ok: r.ok, statusCode: r.statusCode, latencyMs: r.latencyMs, error: r.error, url: url.url };
      return data({ test, testError: null });
    }

    case "create-monitor": {
      const res = await createCustomMonitor({
        id: String(fd.get("id") ?? ""),
        name: String(fd.get("name") ?? ""),
        url: String(fd.get("url") ?? ""),
        method: String(fd.get("method") ?? "GET"),
        expectStatus: String(fd.get("expectStatus") ?? ""),
        expectBody: String(fd.get("expectBody") ?? ""),
        createdByEmail: email,
      });
      if (!res.ok) return fail(res.error);
      return redirect(`${OPS_BASE}/monitors?done=monitor-created`);
    }

    case "update-monitor": {
      const res = await updateCustomMonitor({
        id: String(fd.get("id") ?? ""),
        name: String(fd.get("name") ?? ""),
        url: String(fd.get("url") ?? ""),
        method: String(fd.get("method") ?? "GET"),
        expectStatus: String(fd.get("expectStatus") ?? ""),
        expectBody: String(fd.get("expectBody") ?? ""),
      });
      if (!res.ok) return fail(res.error);
      return redirect(`${OPS_BASE}/monitors?done=monitor-saved`);
    }

    case "pause-monitor":
    case "resume-monitor": {
      const pause = intent === "pause-monitor";
      if (!(await setCustomMonitorPaused(String(fd.get("id") ?? ""), pause))) return fail("Monitor not found.");
      return redirect(`${OPS_BASE}/monitors?done=${pause ? "monitor-paused" : "monitor-resumed"}`);
    }

    case "delete-monitor": {
      if (!(await deleteCustomMonitor(String(fd.get("id") ?? "")))) return fail("Monitor not found.");
      return redirect(`${OPS_BASE}/monitors?done=monitor-deleted`);
    }

    case "import-incident-timeline": {
      const status = parseStatus(fd.get("status"));
      if (!status) return fail("Choose a status (import).");
      const created = pickedTime(fd, "createdAt");
      const resolved = pickedTime(fd, "resolvedAt");
      const updateAt = pickedTime(fd, "updateAt");
      if (!created.date || created.invalid || resolved.invalid || updateAt.invalid) return fail("Check the import dates.");
      const updateFrom = parseStatus(fd.get("updateFrom"));
      const updateTo = parseStatus(fd.get("updateTo"));
      const updateMessage = String(fd.get("updateMessage") ?? "").trim();
      let updates: ManualIncidentUpdateRow[] | undefined;
      if (updateAt.date) {
        if (!updateFrom || !updateTo) return fail("An imported update needs both a from and a to status.");
        updates = [
          {
            at: updateAt.date,
            authorEmail: (String(fd.get("updateAuthorEmail") ?? "").trim() || email).toLowerCase(),
            fromSeverity: updateFrom,
            toSeverity: updateTo,
            message: updateMessage,
          },
        ];
      } else if (updateFrom || updateTo || updateMessage) {
        return fail("Pick the update's time when you add an update.");
      }
      const ins = await insertManualIncidentWithTimeline({
        title: String(fd.get("title") ?? "").trim(),
        body: String(fd.get("body") ?? ""),
        severity: status,
        authorEmail: String(fd.get("noticeAuthorEmail") ?? "").trim() || email,
        affectedTargetIds: monitorsFrom("affectedTargets"),
        createdAt: created.date,
        resolvedAt: status === "resolved" ? resolved.date : null,
        updates,
      });
      if (!ins.ok) return fail(ins.error);
      return redirect(incidentUrl(ins.id, "imported"));
    }
  }
  return fail("Unknown intent.");
}
