import { ObjectId } from "mongodb";

import {
  formatDateTimeMediumUtc,
} from "~/lib/format-datetime";
import {
  labelsForTargetIds,
  normalizeAffectedTargetIds,
} from "~/lib/status-affected-targets";
import { getCollection } from "~/lib/mongodb.server";
import { STATUS_MANUAL_INCIDENTS_COLLECTION } from "~/lib/mongodb-schema.server";
import {
  INCIDENT_REPORT_FIELDS,
  INCIDENT_REPORT_FIELD_MAX,
  MANUAL_INCIDENT_BODY_MAX,
  MANUAL_INCIDENT_SEVERITIES,
  MANUAL_INCIDENT_TITLE_MAX,
  isManualIncidentImpact,
  type IncidentReportText,
  type ManualIncidentImpact,
  type ManualIncidentPublic,
  type ManualIncidentSeverity,
  type ManualIncidentUpdateNotifyPayload,
  type ManualIncidentUpdatePublic,
} from "~/lib/status-manual-incidents";
import { getStatusTargets } from "~/lib/status-targets.server";

export type {
  ManualIncidentPublic,
  ManualIncidentSeverity,
  ManualIncidentUpdateNotifyPayload,
};
export { MANUAL_INCIDENT_SEVERITIES };

export type ManualIncidentUpdateRow = {
  at: Date;
  authorEmail: string;
  fromSeverity: ManualIncidentSeverity;
  toSeverity: ManualIncidentSeverity;
  message: string;
};

export type IncidentReportRow = IncidentReportText & {
  authorEmail: string;
  createdAt: Date;
  updatedAt: Date;
  /** null while it's a draft. */
  publishedAt: Date | null;
};

export type ManualIncidentRow = {
  _id: ObjectId;
  title: string;
  body: string;
  severity: ManualIncidentSeverity;
  affectedTargetIds?: string[];
  createdAt: Date;
  updatedAt: Date;
  authorEmail: string;
  impact?: ManualIncidentImpact;
  resolvedAt: Date | null;
  updates?: ManualIncidentUpdateRow[];
  /** Last silent correction from the ops page (no subscriber email). */
  editedAt?: Date;
  /** Post-incident report (draft or published). */
  report?: IncidentReportRow;
  /** Set when removed from the public status page (soft delete); row kept for restore. */
  deletedAt?: Date;
};

function mapUpdatesToPublic(
  rows: ManualIncidentUpdateRow[] | undefined,
): ManualIncidentUpdatePublic[] {
  if (!rows?.length) return [];
  const mapped = rows.map((u) => ({
    at: u.at.toISOString(),
    atLabel: formatDateTimeMediumUtc(u.at.toISOString()),
    fromSeverity: u.fromSeverity,
    toSeverity: u.toSeverity,
    message: u.message,
  }));
  mapped.sort((a, b) => b.at.localeCompare(a.at));
  return mapped;
}

function rowToPublic(
  row: ManualIncidentRow,
  targets: ReturnType<typeof getStatusTargets>,
): ManualIncidentPublic {
  const iso = row.createdAt.toISOString();
  const res = row.resolvedAt;
  const resolvedIso = res ? res.toISOString() : null;
  const ids = row.affectedTargetIds ?? [];
  return {
    id: row._id.toHexString(),
    title: row.title,
    body: row.body,
    severity: row.severity,
    createdAt: iso,
    createdAtLabel: formatDateTimeMediumUtc(iso),
    ...(row.impact ? { impact: row.impact } : {}),
    resolvedAt: resolvedIso,
    resolvedAtLabel: resolvedIso ? formatDateTimeMediumUtc(resolvedIso) : null,
    affectedTargetIds: ids,
    affectedLabels: labelsForTargetIds(ids, targets),
    updates: mapUpdatesToPublic(row.updates),
    ...(row.report?.publishedAt
      ? {
          report: {
            summary: row.report.summary,
            rootCause: row.report.rootCause,
            resolution: row.report.resolution,
            prevention: row.report.prevention,
            publishedAt: row.report.publishedAt.toISOString(),
            publishedAtLabel: formatDateTimeMediumUtc(row.report.publishedAt.toISOString()),
          },
        }
      : {}),
  };
}

/** Public shape of any row, archived included (for the ops preview). */
export function manualIncidentRowToPublic(row: ManualIncidentRow): ManualIncidentPublic {
  return rowToPublic(row, getStatusTargets());
}

export async function listManualIncidentsPublic(
  limit = 25,
): Promise<ManualIncidentPublic[]> {
  const col = await getCollection<ManualIncidentRow>(
    STATUS_MANUAL_INCIDENTS_COLLECTION,
  );
  if (!col) return [];
  const targets = getStatusTargets();
  const rows = await col
    .find({ deletedAt: { $exists: false } })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();
  return rows.map((r) => rowToPublic(r, targets));
}

/**
 * Operator notices that could affect any moment in [rangeStart, rangeEnd] (for uptime adjustment).
 */
export async function listManualIncidentRowsOverlappingRange(
  rangeStart: Date,
  rangeEnd: Date,
): Promise<ManualIncidentRow[]> {
  const col = await getCollection<ManualIncidentRow>(
    STATUS_MANUAL_INCIDENTS_COLLECTION,
  );
  if (!col) return [];
  return col
    .find({
      deletedAt: { $exists: false },
      createdAt: { $lte: rangeEnd },
      $or: [{ resolvedAt: null }, { resolvedAt: { $gt: rangeStart } }],
    })
    .sort({ createdAt: 1 })
    .limit(200)
    .toArray();
}

export async function listManualIncidentsForAdmin(
  limit = 100,
): Promise<ManualIncidentRow[]> {
  const col = await getCollection<ManualIncidentRow>(
    STATUS_MANUAL_INCIDENTS_COLLECTION,
  );
  if (!col) return [];
  return col.find({}).sort({ createdAt: -1 }).limit(limit).toArray();
}

const MANUAL_INCIDENT_UPDATE_MESSAGE_MAX = 8000;

/** How far back "started at" may go when publishing a notice for an issue already under way. */
const MANUAL_INCIDENT_MAX_BACKDATE_MS = 30 * 24 * 60 * 60 * 1000;

export async function insertManualIncident(opts: {
  title: string;
  body: string;
  severity: ManualIncidentSeverity;
  authorEmail: string;
  affectedTargetIds?: string[];
  impact?: ManualIncidentImpact;
  /** When the issue began, if before publishing (e.g. the first failed check). Defaults to now. */
  startedAt?: Date | null;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const title = opts.title.trim();
  const body = opts.body.trim();
  if (!title || title.length > 200) {
    return { ok: false, error: "Title is required (max 200 characters)." };
  }
  if (!body || body.length > 20000) {
    return { ok: false, error: "Report body is required (max 20,000 characters)." };
  }
  if (!MANUAL_INCIDENT_SEVERITIES.includes(opts.severity)) {
    return { ok: false, error: "Invalid severity." };
  }
  const validIds = new Set(getStatusTargets().map((t) => t.id));
  const affectedTargetIds = normalizeAffectedTargetIds(
    opts.affectedTargetIds ?? [],
    validIds,
  );
  const col = await getCollection<ManualIncidentRow>(
    STATUS_MANUAL_INCIDENTS_COLLECTION,
  );
  if (!col) return { ok: false, error: "MongoDB is not configured." };
  if (opts.impact !== undefined && !isManualIncidentImpact(opts.impact)) {
    return { ok: false, error: "Invalid impact." };
  }
  const now = new Date();
  const startedAt = opts.startedAt ?? now;
  if (Number.isNaN(startedAt.getTime())) return { ok: false, error: "Invalid start time." };
  if (startedAt.getTime() > now.getTime() + 5 * 60 * 1000) {
    return { ok: false, error: "Start time is in the future." };
  }
  if (now.getTime() - startedAt.getTime() > MANUAL_INCIDENT_MAX_BACKDATE_MS) {
    return { ok: false, error: "Start time is more than 30 days ago; use the import form for older notices." };
  }
  const resolvedAt = opts.severity === "resolved" ? now : null;
  const _id = new ObjectId();
  await col.insertOne({
    _id,
    title,
    body,
    severity: opts.severity,
    ...(opts.impact ? { impact: opts.impact } : {}),
    ...(affectedTargetIds.length ? { affectedTargetIds } : {}),
    createdAt: startedAt,
    updatedAt: now,
    authorEmail: opts.authorEmail.trim().toLowerCase(),
    resolvedAt,
  });
  return { ok: true, id: _id.toHexString() };
}

/**
 * Insert a notice with explicit times and optional update history (e.g. recovery after archive/data loss).
 * Does not send subscriber emails.
 */
export async function insertManualIncidentWithTimeline(opts: {
  title: string;
  body: string;
  severity: ManualIncidentSeverity;
  authorEmail: string;
  affectedTargetIds?: string[];
  createdAt: Date;
  resolvedAt: Date | null;
  updates?: ManualIncidentUpdateRow[];
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const title = opts.title.trim();
  const body = opts.body.trim();
  if (!title || title.length > 200) {
    return { ok: false, error: "Title is required (max 200 characters)." };
  }
  if (!body || body.length > 20000) {
    return { ok: false, error: "Report body is required (max 20,000 characters)." };
  }
  if (!MANUAL_INCIDENT_SEVERITIES.includes(opts.severity)) {
    return { ok: false, error: "Invalid severity." };
  }
  const ca = opts.createdAt.getTime();
  if (!Number.isFinite(ca)) {
    return { ok: false, error: "Invalid created at time." };
  }
  let resolvedAt: Date | null = opts.resolvedAt;
  if (opts.severity === "resolved") {
    if (!resolvedAt || !Number.isFinite(resolvedAt.getTime())) {
      return {
        ok: false,
        error: "Resolved notices need a valid resolved-at time (ISO 8601 UTC).",
      };
    }
    if (resolvedAt.getTime() < ca) {
      return {
        ok: false,
        error: "Resolved at must be on or after created at.",
      };
    }
  } else {
    resolvedAt = null;
  }
  const validIds = new Set(getStatusTargets().map((t) => t.id));
  const affectedTargetIds = normalizeAffectedTargetIds(
    opts.affectedTargetIds ?? [],
    validIds,
  );
  const updates = opts.updates ?? [];
  for (const u of updates) {
    if (!Number.isFinite(u.at.getTime())) {
      return { ok: false, error: "Invalid update timestamp." };
    }
    if (!MANUAL_INCIDENT_SEVERITIES.includes(u.fromSeverity)) {
      return { ok: false, error: "Invalid update (from severity)." };
    }
    if (!MANUAL_INCIDENT_SEVERITIES.includes(u.toSeverity)) {
      return { ok: false, error: "Invalid update (to severity)." };
    }
    if (u.message.length > MANUAL_INCIDENT_UPDATE_MESSAGE_MAX) {
      return {
        ok: false,
        error: `Update message too long (max ${MANUAL_INCIDENT_UPDATE_MESSAGE_MAX}).`,
      };
    }
    if (u.at.getTime() < ca) {
      return {
        ok: false,
        error: "Each update must be on or after created at.",
      };
    }
  }
  const col = await getCollection<ManualIncidentRow>(
    STATUS_MANUAL_INCIDENTS_COLLECTION,
  );
  if (!col) return { ok: false, error: "MongoDB is not configured." };
  const authorEmail = opts.authorEmail.trim().toLowerCase();
  const timeMs = [ca, ...updates.map((u) => u.at.getTime())];
  if (resolvedAt) timeMs.push(resolvedAt.getTime());
  const updatedAt = new Date(Math.max(...timeMs));
  const _id = new ObjectId();
  await col.insertOne({
    _id,
    title,
    body,
    severity: opts.severity,
    ...(affectedTargetIds.length ? { affectedTargetIds } : {}),
    createdAt: opts.createdAt,
    updatedAt,
    authorEmail,
    resolvedAt,
    ...(updates.length ? { updates } : {}),
  });
  return { ok: true, id: _id.toHexString() };
}

export type UpdateManualIncidentResult =
  | { ok: true; skipped: true }
  | { ok: true; skipped: false; notify: ManualIncidentUpdateNotifyPayload }
  | { ok: false; error: string };

export async function updateManualIncident(opts: {
  hexId: string;
  severity: ManualIncidentSeverity;
  message?: string;
  authorEmail: string;
}): Promise<UpdateManualIncidentResult> {
  if (!MANUAL_INCIDENT_SEVERITIES.includes(opts.severity)) {
    return { ok: false, error: "Invalid severity." };
  }
  const message = (opts.message ?? "").trim();
  if (message.length > MANUAL_INCIDENT_UPDATE_MESSAGE_MAX) {
    return {
      ok: false,
      error: `Update message is too long (max ${MANUAL_INCIDENT_UPDATE_MESSAGE_MAX} characters).`,
    };
  }
  let oid: ObjectId;
  try {
    oid = new ObjectId(opts.hexId);
  } catch {
    return { ok: false, error: "Invalid incident id." };
  }
  const col = await getCollection<ManualIncidentRow>(
    STATUS_MANUAL_INCIDENTS_COLLECTION,
  );
  if (!col) return { ok: false, error: "MongoDB is not configured." };
  const row = await col.findOne({ _id: oid });
  if (!row) return { ok: false, error: "Incident not found." };
  if (row.deletedAt) {
    return {
      ok: false,
      error: "This notice is archived. Restore it before editing.",
    };
  }
  const fromSev = row.severity;
  const toSev = opts.severity;
  if (fromSev === toSev && !message) {
    return { ok: true, skipped: true };
  }
  const now = new Date();
  const resolvedAt =
    fromSev === toSev
      ? row.resolvedAt
      : toSev === "resolved"
        ? (row.resolvedAt ?? now)
        : null;
  const authorEmail = opts.authorEmail.trim().toLowerCase();
  const newEntry: ManualIncidentUpdateRow = {
    at: now,
    authorEmail,
    fromSeverity: fromSev,
    toSeverity: toSev,
    message,
  };
  await col.updateOne(
    { _id: oid },
    {
      $set: {
        ...(fromSev !== toSev
          ? { severity: toSev, resolvedAt }
          : {}),
        updatedAt: now,
      },
      $push: { updates: newEntry },
    },
  );
  return {
    ok: true,
    skipped: false,
    notify: {
      title: row.title,
      body: row.body,
      fromSeverity: fromSev,
      toSeverity: toSev,
      ...(row.affectedTargetIds?.length
        ? { affectedTargetIds: row.affectedTargetIds }
        : {}),
      updateMessage: message,
    },
  };
}

/**
 * Correct a published notice in place: title, report, impact, monitors and the text of earlier
 * updates. Sends no email and adds no timeline entry (it's for typos and wording, not news);
 * status changes go through `updateManualIncident`.
 */
export async function editManualIncident(opts: {
  hexId: string;
  title: string;
  body: string;
  impact: ManualIncidentImpact | null;
  affectedTargetIds: string[];
  /** New text per update, by index in the stored `updates` array. */
  updateMessages: Record<number, string>;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const title = opts.title.trim();
  const body = opts.body.trim();
  if (!title || title.length > MANUAL_INCIDENT_TITLE_MAX) {
    return { ok: false, error: `Title is required (max ${MANUAL_INCIDENT_TITLE_MAX} characters).` };
  }
  if (!body || body.length > MANUAL_INCIDENT_BODY_MAX) {
    return { ok: false, error: "Report body is required (max 20,000 characters)." };
  }
  if (opts.impact !== null && !isManualIncidentImpact(opts.impact)) {
    return { ok: false, error: "Invalid impact." };
  }
  let oid: ObjectId;
  try {
    oid = new ObjectId(opts.hexId);
  } catch {
    return { ok: false, error: "Invalid incident id." };
  }
  const col = await getCollection<ManualIncidentRow>(STATUS_MANUAL_INCIDENTS_COLLECTION);
  if (!col) return { ok: false, error: "MongoDB is not configured." };
  const row = await col.findOne({ _id: oid });
  if (!row) return { ok: false, error: "Incident not found." };

  const set: Record<string, unknown> = { title, body, editedAt: new Date() };
  const unset: Record<string, ""> = {};
  if (opts.impact) set.impact = opts.impact;
  else unset.impact = "";
  const validIds = new Set(getStatusTargets().map((t) => t.id));
  const affectedTargetIds = normalizeAffectedTargetIds(opts.affectedTargetIds, validIds);
  if (affectedTargetIds.length) set.affectedTargetIds = affectedTargetIds;
  else unset.affectedTargetIds = "";
  for (const [k, raw] of Object.entries(opts.updateMessages)) {
    const i = Number(k);
    if (!Number.isInteger(i) || i < 0 || i >= (row.updates?.length ?? 0)) {
      return { ok: false, error: "Update not found; reload and try again." };
    }
    const message = raw.trim();
    if (message.length > MANUAL_INCIDENT_UPDATE_MESSAGE_MAX) {
      return { ok: false, error: `Update message is too long (max ${MANUAL_INCIDENT_UPDATE_MESSAGE_MAX} characters).` };
    }
    set[`updates.${i}.message`] = message;
  }
  // Guard against a concurrent status update shifting the array between load and save.
  const r = await col.updateOne(
    row.updates?.length
      ? { _id: oid, updates: { $size: row.updates.length } }
      : { _id: oid, $or: [{ updates: { $exists: false } }, { updates: { $size: 0 } }] },
    { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
  );
  if (r.matchedCount === 0) {
    return { ok: false, error: "The notice changed while you were editing; reload and try again." };
  }
  return { ok: true };
}

/** Hide from public status / RSS / uptime; row remains in Mongo for restore. */
export async function archiveManualIncidentById(hexId: string): Promise<boolean> {
  let oid: ObjectId;
  try {
    oid = new ObjectId(hexId);
  } catch {
    return false;
  }
  const col = await getCollection<ManualIncidentRow>(
    STATUS_MANUAL_INCIDENTS_COLLECTION,
  );
  if (!col) return false;
  const now = new Date();
  const r = await col.updateOne(
    { _id: oid, deletedAt: { $exists: false } },
    { $set: { deletedAt: now, updatedAt: now } },
  );
  return r.matchedCount === 1;
}

export async function restoreManualIncidentById(hexId: string): Promise<boolean> {
  let oid: ObjectId;
  try {
    oid = new ObjectId(hexId);
  } catch {
    return false;
  }
  const col = await getCollection<ManualIncidentRow>(
    STATUS_MANUAL_INCIDENTS_COLLECTION,
  );
  if (!col) return false;
  const now = new Date();
  const r = await col.updateOne(
    { _id: oid, deletedAt: { $exists: true } },
    { $set: { updatedAt: now }, $unset: { deletedAt: "" } },
  );
  return r.matchedCount === 1;
}

/** Irreversible removal (e.g. GDPR). Prefer `archiveManualIncidentById` for normal ops. */
export async function purgeManualIncidentById(hexId: string): Promise<boolean> {
  let oid: ObjectId;
  try {
    oid = new ObjectId(hexId);
  } catch {
    return false;
  }
  const col = await getCollection<ManualIncidentRow>(
    STATUS_MANUAL_INCIDENTS_COLLECTION,
  );
  if (!col) return false;
  const r = await col.deleteOne({ _id: oid });
  return r.deletedCount === 1;
}

export async function getManualIncidentForAdmin(hexId: string): Promise<ManualIncidentRow | null> {
  let oid: ObjectId;
  try {
    oid = new ObjectId(hexId);
  } catch {
    return null;
  }
  const col = await getCollection<ManualIncidentRow>(STATUS_MANUAL_INCIDENTS_COLLECTION);
  if (!col) return null;
  return col.findOne({ _id: oid });
}

/**
 * Create or replace an incident's post-incident report. `publish: true` makes it public
 * (keeping the first publish time); `false` keeps or turns it into a draft. Sends no email.
 */
export async function saveIncidentReport(opts: {
  hexId: string;
  text: IncidentReportText;
  publish: boolean;
  authorEmail: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const text = {} as IncidentReportText;
  for (const f of INCIDENT_REPORT_FIELDS) {
    const v = (opts.text[f] ?? "").trim();
    if (v.length > INCIDENT_REPORT_FIELD_MAX) {
      return { ok: false, error: `Each section can be at most ${INCIDENT_REPORT_FIELD_MAX.toLocaleString("en")} characters.` };
    }
    text[f] = v;
  }
  if (!text.summary) return { ok: false, error: "“What happened” is required." };
  if (opts.publish && !text.rootCause && !text.resolution) {
    return { ok: false, error: "Add a root cause or how it was fixed before publishing." };
  }
  const row = await getManualIncidentForAdmin(opts.hexId);
  if (!row) return { ok: false, error: "Incident not found." };
  if (opts.publish && row.severity !== "resolved") {
    return { ok: false, error: "Resolve the incident before publishing its report. You can save a draft now." };
  }
  const col = await getCollection<ManualIncidentRow>(STATUS_MANUAL_INCIDENTS_COLLECTION);
  if (!col) return { ok: false, error: "MongoDB is not configured." };
  const now = new Date();
  const report: IncidentReportRow = {
    ...text,
    authorEmail: row.report?.authorEmail ?? opts.authorEmail.trim().toLowerCase(),
    createdAt: row.report?.createdAt ?? now,
    updatedAt: now,
    publishedAt: opts.publish ? row.report?.publishedAt ?? now : null,
  };
  await col.updateOne({ _id: row._id }, { $set: { report, updatedAt: now } });
  return { ok: true };
}

export async function deleteIncidentReport(hexId: string): Promise<boolean> {
  const row = await getManualIncidentForAdmin(hexId);
  if (!row?.report) return false;
  const col = await getCollection<ManualIncidentRow>(STATUS_MANUAL_INCIDENTS_COLLECTION);
  if (!col) return false;
  const r = await col.updateOne({ _id: row._id }, { $unset: { report: "" }, $set: { updatedAt: new Date() } });
  return r.modifiedCount === 1;
}
