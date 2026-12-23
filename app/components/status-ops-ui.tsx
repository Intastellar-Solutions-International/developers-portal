import { useState } from "react";
import { Form, Link, useActionData, useFetcher, useNavigation } from "react-router";

import { StatusManualIncidents } from "~/components/status-manual-incidents";
import { formatDateTimeMediumUtc } from "~/lib/format-datetime";
import {
  INCIDENT_REPORT_FIELDS,
  MANUAL_INCIDENT_BODY_MAX,
  MANUAL_INCIDENT_IMPACTS,
  MANUAL_INCIDENT_SEVERITIES,
  MANUAL_INCIDENT_TITLE_MAX,
  INCIDENT_REPORT_FIELD_MAX,
  type IncidentReportText,
  type ManualIncidentImpact,
  type ManualIncidentPublic,
  type ManualIncidentSeverity,
} from "~/lib/status-manual-incidents";
import {
  EMPTY_INCIDENT_DRAFT,
  INCIDENT_TEMPLATES,
  OPS_BASE,
  REPORT_PLACEHOLDERS,
  RESOLVED_UPDATE_TEXT,
  STATUS_HINT,
  capitalize,
  incidentEmailText,
  maintenanceIdFrom,
  monitorIdFrom,
  plural,
  type MonitorTestResult,
  type IncidentDraft,
  type OpsAudience,
  type OpsIncident,
  type OpsMonitor,
  type OpsMonitorState,
  type OpsReportState,
} from "~/lib/status-ops";
import type { StatusPageCopy } from "~/lib/status-page-copy";
import { formatUtcShort, utcIsoToZonedLocal, zonedLocalToUtcIso } from "~/lib/zoned-time";

/* ───────── Styles ───────── */

export const card = "card p-5 sm:p-6";
export const fieldLabel = "block text-sm";
export const labelText = "text-fg-muted";
export const secondaryBtn =
  "inline-flex items-center justify-center rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-sm font-medium text-fg-soft hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50";
export const primaryBtn = "btn-primary px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50";
export const dangerLink = "text-sm text-red-600 hover:underline dark:text-red-400";
export const code = "rounded bg-subtle px-1 font-mono text-xs";

/* ───────── Page chrome ───────── */

export function PageHeader({ title, intro, actions }: { title: React.ReactNode; intro?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-fg">{title}</h1>
        {intro ? <p className="mt-1 text-sm text-fg-subtle">{intro}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** The current route's action error. Render it inside the route that owns the form. */
export function ActionError() {
  const actionData = useActionData() as { error?: string } | undefined;
  if (!actionData?.error) return null;
  return (
    <p
      className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-100"
      role="alert"
    >
      {actionData.error}
    </p>
  );
}

export function SubmitButton({ children, className = primaryBtn, disabled, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const busy = useNavigation().state === "submitting";
  return (
    <button type="submit" className={className} disabled={disabled || busy} {...rest}>
      {children}
    </button>
  );
}

/* ───────── Badges ───────── */

const STATUS_CLASS: Record<ManualIncidentSeverity, string> = {
  investigating: "bg-amber-100 text-amber-950 dark:bg-amber-950/50 dark:text-amber-100",
  identified: "bg-orange-100 text-orange-950 dark:bg-orange-950/50 dark:text-orange-100",
  monitoring: "bg-sky-100 text-sky-950 dark:bg-sky-950/50 dark:text-sky-100",
  resolved: "bg-emerald-100 text-emerald-950 dark:bg-emerald-950/50 dark:text-emerald-100",
};

export function StatusBadge({ status }: { status: ManualIncidentSeverity }) {
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_CLASS[status]}`}>{capitalize(status)}</span>;
}

const IMPACT_CLASS: Record<ManualIncidentImpact, string> = {
  minor: "border-line-strong text-fg-muted",
  major: "border-orange-300 text-orange-800 dark:border-orange-800 dark:text-orange-200",
  critical: "border-red-300 text-red-700 dark:border-red-800 dark:text-red-300",
};

export function ImpactBadge({ impact }: { impact: ManualIncidentImpact | null }) {
  if (!impact) return null;
  return <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${IMPACT_CLASS[impact]}`}>{capitalize(impact)}</span>;
}

export function ReportBadge({ state }: { state: OpsReportState }) {
  if (state === "none") return null;
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${state === "published" ? "bg-accent/10 text-accent" : "bg-subtle text-fg-muted"}`}
    >
      {state === "published" ? "Report" : "Report draft"}
    </span>
  );
}

/* ───────── Fields ───────── */

/** Danish-time picker with the UTC value beside it. Posts `<name>Local`; the server converts. */
export function DateTimeField({
  name,
  text,
  value,
  onChange,
  required,
  hint,
}: {
  name: string;
  text: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  hint?: string;
}) {
  const iso = value ? zonedLocalToUtcIso(value) : null;
  return (
    <label className={fieldLabel}>
      <span className={labelText}>
        {text} <span className="text-fg-faint">(Danish time)</span>
      </span>
      <input
        type="datetime-local"
        name={`${name}Local`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className="mt-1 field font-mono"
      />
      <span className="mt-1 block text-xs tabular-nums text-fg-subtle">{iso ? `= ${formatUtcShort(iso)}` : hint ?? " "}</span>
    </label>
  );
}

export function MonitorChecks({
  monitors,
  selected,
  onChange,
}: {
  monitors: OpsMonitor[];
  selected: string[];
  onChange?: (ids: string[]) => void;
}) {
  return (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
      {monitors.map((m) => (
        <label key={m.id} className="flex cursor-pointer items-center gap-2 text-sm text-fg-soft">
          <input
            type="checkbox"
            name="affectedTargets"
            value={m.id}
            {...(onChange
              ? {
                  checked: selected.includes(m.id),
                  onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                    onChange(e.target.checked ? [...selected, m.id] : selected.filter((x) => x !== m.id)),
                }
              : { defaultChecked: selected.includes(m.id) })}
            className="rounded border-line-strong"
          />
          {m.name}
        </label>
      ))}
    </div>
  );
}

export function StatusSelect({
  name = "status",
  value,
  onChange,
  defaultValue,
}: {
  name?: string;
  value?: ManualIncidentSeverity;
  onChange?: (v: ManualIncidentSeverity) => void;
  defaultValue?: string;
}) {
  return (
    <select
      name={name}
      required
      className="mt-1 field"
      {...(onChange ? { value, onChange: (e: React.ChangeEvent<HTMLSelectElement>) => onChange(e.target.value as ManualIncidentSeverity) } : { defaultValue })}
    >
      {MANUAL_INCIDENT_SEVERITIES.map((s) => (
        <option key={s} value={s}>
          {capitalize(s)}
        </option>
      ))}
    </select>
  );
}

export function ImpactSelect({
  value,
  onChange,
  defaultValue,
}: {
  value?: string;
  onChange?: (v: ManualIncidentImpact | "") => void;
  defaultValue?: string;
}) {
  return (
    <select
      name="impact"
      className="mt-1 field"
      {...(onChange ? { value, onChange: (e: React.ChangeEvent<HTMLSelectElement>) => onChange(e.target.value as ManualIncidentImpact | "") } : { defaultValue })}
    >
      <option value="">Not set</option>
      {MANUAL_INCIDENT_IMPACTS.map((i) => (
        <option key={i} value={i}>
          {capitalize(i)}
        </option>
      ))}
    </select>
  );
}

export function EmailNote({ children, sends }: { children: React.ReactNode; sends: boolean }) {
  return (
    <p
      className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs ${sends ? "bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100" : "bg-subtle text-fg-muted"}`}
    >
      <span aria-hidden="true">{sends ? "✉" : "○"}</span>
      <span>{children}</span>
    </p>
  );
}

/* ───────── Public preview ───────── */

export function PublicPreview({ incident, copy, caption = "Preview: how it looks on /status" }: { incident: ManualIncidentPublic; copy: StatusPageCopy; caption?: string }) {
  return (
    <div>
      <p className={`text-sm ${labelText}`}>{caption}</p>
      <div className="mt-1.5 rounded-lg border border-dashed border-line-strong p-3 [&_section]:mt-0">
        <StatusManualIncidents incidents={[incident]} copy={copy} reportsOpen />
      </div>
    </div>
  );
}

/* ───────── Monitors ───────── */

export function newIncidentHref(s: OpsMonitorState): string {
  const q = new URLSearchParams({ monitor: s.id });
  if (s.failures[0]) q.set("start", s.failures[0].startAt);
  return `${OPS_BASE}/incidents/new?${q}`;
}

export function MonitorList({ states, compact }: { states: OpsMonitorState[]; compact?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {states.map((s) => (
        <li key={s.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2 font-medium text-fg">
              <span
                aria-hidden="true"
                className={`size-2.5 shrink-0 rounded-full ${s.ok === false ? "bg-red-500" : s.ok ? "bg-emerald-500" : "bg-subtle ring-1 ring-line-strong"}`}
              />
              {s.name}
              {s.source === "custom" ? (
                <span className="rounded-full bg-subtle px-1.5 py-0.5 text-[11px] font-medium text-fg-muted">Added here</span>
              ) : null}
              <span className="text-xs font-normal text-fg-subtle">
                {s.paused
                  ? "paused"
                  : s.ok === null
                  ? "not checked yet"
                  : s.ok
                    ? `${s.statusCode ?? ""} · ${s.latencyMs ?? "?"} ms`
                    : s.error ?? (s.statusCode != null ? `HTTP ${s.statusCode}` : "no response")}
              </span>
            </p>
            {!compact ? <p className="mt-0.5 truncate pl-[18px] font-mono text-xs text-fg-faint">{s.url}</p> : null}
            {s.failures.length ? (
              <ul className="mt-1.5 space-y-0.5 pl-[18px] text-xs text-fg-subtle">
                {s.failures.map((f) => (
                  <li key={f.startAt}>
                    <span className="tabular-nums">{f.rangeLabel}</span> · {f.summary}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-0.5 pl-[18px] text-xs text-fg-faint">No failures in the last 14 days</p>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            {!compact && s.source === "custom" ? <CustomMonitorControls s={s} /> : null}
            {!s.paused && (s.ok === false || s.failures.length) ? (
              <Link to={newIncidentHref(s)} className={`${s.ok === false ? "btn-primary px-3 py-1.5 text-sm" : secondaryBtn} shrink-0`}>
                Create incident
              </Link>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

function CustomMonitorControls({ s }: { s: OpsMonitorState }) {
  return (
    <>
      <Link to={`${OPS_BASE}/monitors/${encodeURIComponent(s.id)}`} className="text-sm text-accent hover:underline">
        Edit
      </Link>
      <Form method="post">
        <input type="hidden" name="intent" value={s.paused ? "resume-monitor" : "pause-monitor"} />
        <input type="hidden" name="id" value={s.id} />
        <button type="submit" className="text-sm text-fg-muted hover:text-fg hover:underline">
          {s.paused ? "Resume" : "Pause"}
        </button>
      </Form>
      <Form
        method="post"
        onSubmit={(e) => {
          if (!confirm(`Delete the monitor “${s.name}”? It disappears from /status. Pause it instead to keep it for later.`)) e.preventDefault();
        }}
      >
        <input type="hidden" name="intent" value="delete-monitor" />
        <input type="hidden" name="id" value={s.id} />
        <button type="submit" className={dangerLink}>
          Delete
        </button>
      </Form>
    </>
  );
}

/** Create (no `existing`) or edit a monitor added from the ops pages. */
export function MonitorForm({
  existing,
}: {
  existing?: { id: string; name: string; url: string; method: "GET" | "HEAD"; expectStatus: string; expectBody: string };
}) {
  const [name, setName] = useState(existing?.name ?? "");
  const [url, setUrl] = useState(existing?.url ?? "");
  const [method, setMethod] = useState<"GET" | "HEAD">(existing?.method ?? "GET");
  const [expectStatus, setExpectStatus] = useState(existing?.expectStatus ?? "");
  const [expectBody, setExpectBody] = useState(existing?.expectBody ?? "");
  const [customId, setCustomId] = useState<string | null>(null);
  const id = existing?.id ?? customId ?? monitorIdFrom(name);
  const tester = useFetcher<{ test: MonitorTestResult | null; testError: string | null; error?: string }>();
  const testing = tester.state !== "idle";
  const result = tester.data;
  // Only show a result for what's in the form now.
  const resultFresh = result?.test ? result.test.url === safeUrl(url) : Boolean(result?.testError);

  return (
    <Form method="post" className="space-y-3">
      <input type="hidden" name="intent" value={existing ? "update-monitor" : "create-monitor"} />
      <label className={fieldLabel}>
        <span className={labelText}>Name</span>
        <input
          name="name"
          required
          autoFocus
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1 field"
          placeholder="Billing API"
        />
        <span className="mt-1 block text-xs text-fg-subtle">Shown on /status exactly like this.</span>
      </label>
      <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
        <label className={fieldLabel}>
          <span className={labelText}>URL to check</span>
          <input
            name="url"
            type="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="mt-1 field font-mono"
            placeholder="https://api.example.com/health"
            inputMode="url"
          />
        </label>
        <label className={fieldLabel}>
          <span className={labelText}>Method</span>
          <select name="method" value={method} onChange={(e) => setMethod(e.target.value as "GET" | "HEAD")} className="mt-1 field">
            <option value="GET">GET</option>
            <option value="HEAD">HEAD</option>
          </select>
        </label>
      </div>
      <details className="rounded-lg border border-line" open={Boolean(expectStatus || expectBody)}>
        <summary className="cursor-pointer select-none px-3 py-2 text-sm text-fg-soft">
          What counts as up{" "}
          <span className="text-fg-subtle">
            {expectStatus || expectBody
              ? `: ${expectStatus ? `HTTP ${expectStatus}` : "any 2xx"}${expectBody ? ` containing “${expectBody}”` : ""}`
              : ": any 2xx response"}
          </span>
        </summary>
        <div className="grid gap-3 border-t border-line px-3 pb-3 pt-3 sm:grid-cols-[10rem_1fr]">
          <label className={fieldLabel}>
            <span className={labelText}>Status codes</span>
            <input
              name="expectStatus"
              value={expectStatus}
              onChange={(e) => setExpectStatus(e.target.value)}
              placeholder="any 2xx"
              className="mt-1 field font-mono"
              inputMode="numeric"
              autoComplete="off"
            />
          </label>
          <label className={fieldLabel}>
            <span className={labelText}>Response must contain</span>
            <input
              name="expectBody"
              value={expectBody}
              onChange={(e) => setExpectBody(e.target.value)}
              placeholder={method === "HEAD" ? "Not available with HEAD" : 'e.g. "status":"ok"'}
              disabled={method === "HEAD"}
              maxLength={200}
              className="mt-1 field font-mono disabled:opacity-60"
              autoComplete="off"
            />
          </label>
          <p className="text-xs text-fg-subtle sm:col-span-2">
            To check that a backend is running rather than just reachable, call an endpoint that does real work and look for text only a
            working service returns. An expected error counts too: e.g. status <span className="font-mono">401</span> containing{" "}
            <span className="font-mono">invalid-input-secret</span>.
          </p>
        </div>
      </details>
      <p className="text-xs text-fg-subtle">
        Checked every minute with a 12-second limit, following redirects. Use HEAD for large files such as scripts.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!url || testing}
          onClick={() => tester.submit({ intent: "test-monitor", url, method, expectStatus, expectBody: method === "HEAD" ? "" : expectBody }, { method: "post" })}
          className={secondaryBtn}
        >
          {testing ? "Testing…" : "Test now"}
        </button>
        {result && resultFresh && !testing ? (
          result.testError ? (
            <span className="text-sm text-red-600 dark:text-red-400">{result.testError}</span>
          ) : result.test ? (
            <span className={`text-sm ${result.test.ok ? "text-emerald-700 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`} role="status">
              {result.test.ok ? "✓ Passes" : "✗ Would fail"}: {result.test.ok ? `HTTP ${result.test.statusCode}` : result.test.error} in{" "}
              {result.test.latencyMs} ms
            </span>
          ) : null
        ) : null}
      </div>
      <div className={fieldLabel}>
        <label htmlFor="monitor-id" className={labelText}>
          ID
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="monitor-id"
            name="id"
            required
            value={id}
            readOnly={Boolean(existing)}
            onChange={(e) => setCustomId(e.target.value.toLowerCase())}
            pattern="[a-z0-9][a-z0-9\-]{0,62}"
            className={`field font-mono ${existing ? "bg-subtle text-fg-muted" : ""}`}
            autoComplete="off"
          />
          {!existing && customId !== null ? (
            <button type="button" onClick={() => setCustomId(null)} className={`${secondaryBtn} shrink-0`}>
              Reset
            </button>
          ) : null}
        </div>
        <p className="mt-1 text-xs text-fg-subtle">
          {existing ? "The ID can't change: history is stored under it." : "Generated from the name. History is stored under it, so it can't change later."}
        </p>
      </div>
      <SubmitButton>{existing ? "Save monitor" : "Add monitor"}</SubmitButton>
    </Form>
  );
}

function safeUrl(raw: string): string | null {
  try {
    return new URL(raw.trim()).toString();
  } catch {
    return null;
  }
}

/* ───────── Incidents ───────── */

export function IncidentForm({
  monitors,
  audience,
  publicCopy,
  initial,
}: {
  monitors: OpsMonitor[];
  audience: OpsAudience;
  publicCopy: StatusPageCopy;
  initial: IncidentDraft;
}) {
  const [draft, setDraft] = useState<IncidentDraft>(initial);
  const set = <K extends keyof IncidentDraft>(k: K, v: IncidentDraft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const startedIso = draft.startedAtLocal ? zonedLocalToUtcIso(draft.startedAtLocal) : null;
  const preview: ManualIncidentPublic = {
    id: "preview",
    title: draft.title || "Title",
    body: draft.body || "What's happening, who is affected, and when to expect the next update.",
    severity: draft.status,
    // Not `new Date()`: it would differ between server render and hydration.
    createdAt: startedIso ?? "",
    createdAtLabel: startedIso ? formatDateTimeMediumUtc(startedIso) : "when published",
    ...(draft.impact ? { impact: draft.impact } : {}),
    resolvedAt: null,
    resolvedAtLabel: null,
    affectedTargetIds: draft.monitors,
    affectedLabels: monitors.filter((m) => draft.monitors.includes(m.id)).map((m) => m.name),
    updates: [],
  };
  const email = incidentEmailText(audience);
  const dirty = JSON.stringify(draft) !== JSON.stringify(EMPTY_INCIDENT_DRAFT);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Form method="post" className="space-y-3" id="create-incident">
        <input type="hidden" name="intent" value="create-incident" />
        <div>
          <p className={`text-sm ${labelText}`}>Start from a template</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {INCIDENT_TEMPLATES.map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={() => setDraft((d) => ({ ...t.draft, startedAtLocal: d.startedAtLocal }))}
                className="rounded-full border border-line-strong px-2.5 py-1 text-xs text-fg-soft hover:bg-subtle"
              >
                {t.label}
              </button>
            ))}
            {dirty ? (
              <button type="button" onClick={() => setDraft(EMPTY_INCIDENT_DRAFT)} className="px-2 py-1 text-xs text-fg-subtle hover:text-fg">
                Clear
              </button>
            ) : null}
          </div>
        </div>
        <label className={fieldLabel}>
          <span className={labelText}>Title</span>
          <input
            name="title"
            required
            autoFocus
            maxLength={MANUAL_INCIDENT_TITLE_MAX}
            value={draft.title}
            onChange={(e) => set("title", e.target.value)}
            className="mt-1 field"
          />
        </label>
        <label className={fieldLabel}>
          <span className={labelText}>Report</span>
          <textarea
            name="body"
            required
            maxLength={MANUAL_INCIDENT_BODY_MAX}
            rows={6}
            value={draft.body}
            onChange={(e) => set("body", e.target.value)}
            className="mt-1 field"
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={fieldLabel}>
            <span className={labelText}>Status</span>
            <StatusSelect value={draft.status} onChange={(v) => set("status", v)} />
            <span className="mt-1 block text-xs text-fg-subtle">{STATUS_HINT[draft.status]}</span>
          </label>
          <label className={fieldLabel}>
            <span className={labelText}>Impact</span>
            <ImpactSelect value={draft.impact} onChange={(v) => set("impact", v)} />
          </label>
        </div>
        <DateTimeField
          name="startedAt"
          text="Started at"
          value={draft.startedAtLocal}
          onChange={(v) => set("startedAtLocal", v)}
          hint="Leave empty to use the time you publish."
        />
        <fieldset>
          <legend className={`text-sm ${labelText}`}>Affected monitors</legend>
          <MonitorChecks monitors={monitors} selected={draft.monitors} onChange={(ids) => set("monitors", ids)} />
        </fieldset>
        <EmailNote sends={email.sends}>{email.text}</EmailNote>
        <SubmitButton>Publish incident</SubmitButton>
      </Form>
      <PublicPreview incident={preview} copy={publicCopy} caption="Preview: how it will look on /status" />
    </div>
  );
}

export function EditIncidentForm({ ev, monitors, onCancel }: { ev: OpsIncident; monitors: OpsMonitor[]; onCancel: () => void }) {
  return (
    <Form method="post" className="space-y-3">
      <input type="hidden" name="intent" value="edit-incident" />
      <input type="hidden" name="incidentId" value={ev.id} />
      <label className={fieldLabel}>
        <span className={labelText}>Title</span>
        <input name="title" required maxLength={MANUAL_INCIDENT_TITLE_MAX} defaultValue={ev.title} className="mt-1 field" />
      </label>
      <label className={fieldLabel}>
        <span className={labelText}>Report</span>
        <textarea name="body" required maxLength={MANUAL_INCIDENT_BODY_MAX} rows={6} defaultValue={ev.body} className="mt-1 field" />
      </label>
      <label className={fieldLabel}>
        <span className={labelText}>Impact</span>
        <ImpactSelect defaultValue={ev.impact ?? ""} />
      </label>
      <fieldset>
        <legend className={`text-sm ${labelText}`}>Affected monitors</legend>
        <MonitorChecks monitors={monitors} selected={ev.affectedTargetIds} />
      </fieldset>
      {ev.updates.length ? (
        <fieldset className="space-y-2">
          <legend className={`text-sm ${labelText}`}>Update texts</legend>
          {ev.updates.map((u) => (
            <label key={u.index} className={fieldLabel}>
              <span className="text-xs text-fg-subtle">
                {u.atLabel} · {u.from === u.to ? capitalize(u.to) : `${capitalize(u.from)} → ${capitalize(u.to)}`}
              </span>
              <textarea name={`updateMessage-${u.index}`} rows={2} defaultValue={u.message} className="mt-1 field" />
            </label>
          ))}
        </fieldset>
      ) : null}
      <EmailNote sends={false}>Saving corrects the notice in place. No email is sent and no update is added to its timeline.</EmailNote>
      <div className="flex gap-2">
        <SubmitButton>Save changes</SubmitButton>
        <button type="button" onClick={onCancel} className={secondaryBtn}>
          Cancel
        </button>
      </div>
    </Form>
  );
}

export function UpdateStatusForm({ ev, audience }: { ev: OpsIncident; audience: OpsAudience }) {
  const [status, setStatus] = useState<ManualIncidentSeverity>(ev.status === "resolved" ? "resolved" : ev.status);
  const [message, setMessage] = useState("");
  const changes = status !== ev.status || message.trim() !== "";
  const email = incidentEmailText(audience, "Posting this update");
  return (
    <Form method="post" className="space-y-3">
      <input type="hidden" name="intent" value="update-incident-status" />
      <input type="hidden" name="incidentId" value={ev.id} />
      <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
        <label className={fieldLabel}>
          <span className={labelText}>New status</span>
          <StatusSelect value={status} onChange={setStatus} />
          <span className="mt-1 block text-xs text-fg-subtle">{STATUS_HINT[status]}</span>
        </label>
        <div className={fieldLabel}>
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor={`msg-${ev.id}`} className={labelText}>
              Update message
            </label>
            {status === "resolved" && !message ? (
              <button type="button" onClick={() => setMessage(RESOLVED_UPDATE_TEXT)} className="text-xs text-accent hover:underline">
                Use standard “resolved” text
              </button>
            ) : null}
          </div>
          <textarea
            id={`msg-${ev.id}`}
            name="updateMessage"
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="What changed? Customers see this on /status and in the email."
            className="mt-1 field"
          />
        </div>
      </div>
      {changes ? <EmailNote sends={email.sends}>{email.text}</EmailNote> : null}
      <SubmitButton disabled={!changes} className={secondaryBtn}>
        Post update
      </SubmitButton>
    </Form>
  );
}

export function ReportForm({
  incidentId,
  resolved,
  initial,
  published,
  onChange,
}: {
  incidentId: string;
  resolved: boolean;
  initial: IncidentReportText;
  published: boolean;
  onChange: (t: IncidentReportText) => void;
}) {
  const [text, setText] = useState<IncidentReportText>(initial);
  const labels: Record<keyof IncidentReportText, string> = {
    summary: "What happened",
    rootCause: "Root cause",
    resolution: "How we fixed it",
    prevention: "What we're changing",
  };
  const update = (f: keyof IncidentReportText, v: string) => {
    const next = { ...text, [f]: v };
    setText(next);
    onChange(next);
  };
  return (
    <Form method="post" className="space-y-3">
      <input type="hidden" name="intent" value="save-report" />
      <input type="hidden" name="incidentId" value={incidentId} />
      {INCIDENT_REPORT_FIELDS.map((f) => (
        <label key={f} className={fieldLabel}>
          <span className={labelText}>
            {labels[f]}
            {f === "summary" ? null : <span className="text-fg-faint"> (optional)</span>}
          </span>
          <textarea
            name={f}
            rows={f === "summary" ? 5 : 4}
            maxLength={INCIDENT_REPORT_FIELD_MAX}
            required={f === "summary"}
            value={text[f]}
            onChange={(e) => update(f, e.target.value)}
            placeholder={REPORT_PLACEHOLDERS[f]}
            className="mt-1 field"
          />
        </label>
      ))}
      <EmailNote sends={false}>
        {published
          ? "This report is public. Saving updates it in place; Unpublish hides it again. No email is sent."
          : "Saving a draft keeps it private. Publishing adds it to the incident on /status. No email is sent."}
      </EmailNote>
      {!resolved ? <p className="text-xs text-fg-subtle">You can publish once the incident is resolved. Save a draft until then.</p> : null}
      <div className="flex flex-wrap gap-2">
        {published ? (
          <>
            <SubmitButton name="publish" value="1">
              Save changes
            </SubmitButton>
            <SubmitButton name="publish" value="0" className={secondaryBtn}>
              Unpublish
            </SubmitButton>
          </>
        ) : (
          <>
            <SubmitButton name="publish" value="1" disabled={!resolved}>
              Publish report
            </SubmitButton>
            <SubmitButton name="publish" value="0" className={secondaryBtn}>
              Save draft
            </SubmitButton>
          </>
        )}
      </div>
    </Form>
  );
}

/* ───────── Maintenance ───────── */

export function MaintenanceForm({ monitors, audience }: { monitors: OpsMonitor[]; audience: OpsAudience }) {
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [customId, setCustomId] = useState<string | null>(null);
  const id = customId ?? maintenanceIdFrom(title, startsAt);
  const startIso = startsAt ? zonedLocalToUtcIso(startsAt) : null;
  const endIso = endsAt ? zonedLocalToUtcIso(endsAt) : null;
  const backwards = Boolean(startIso && endIso && endIso <= startIso);
  const recipients = audience.maintenanceSubscribers + audience.opsEmails;
  return (
    <Form method="post" className="space-y-3">
      <input type="hidden" name="intent" value="create-maintenance" />
      <label className={fieldLabel}>
        <span className={labelText}>Title</span>
        <input name="title" required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 field" placeholder="Database upgrade" />
      </label>
      <label className={fieldLabel}>
        <span className={labelText}>Summary (optional)</span>
        <input name="summary" className="mt-1 field" placeholder="What's affected and what users will notice" />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <DateTimeField name="startsAt" text="Starts" value={startsAt} onChange={setStartsAt} required />
        <DateTimeField name="endsAt" text="Ends" value={endsAt} onChange={setEndsAt} required />
      </div>
      {backwards ? <p className="text-xs text-red-600 dark:text-red-400">The end is before the start.</p> : null}
      <div className={fieldLabel}>
        <label htmlFor="maintenance-id" className={labelText}>
          ID
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="maintenance-id"
            name="id"
            required
            value={id}
            onChange={(e) => setCustomId(e.target.value)}
            pattern="[a-zA-Z0-9][a-zA-Z0-9\-]{0,62}"
            className="field font-mono"
            autoComplete="off"
          />
          {customId !== null ? (
            <button type="button" onClick={() => setCustomId(null)} className={`${secondaryBtn} shrink-0`}>
              Reset
            </button>
          ) : null}
        </div>
        <p className="mt-1 text-xs text-fg-subtle">
          {customId === null ? "Generated from the title and start date; edit it if you like." : "Custom ID."} It must be unique.
        </p>
      </div>
      <fieldset>
        <legend className={`text-sm ${labelText}`}>Affected monitors (optional)</legend>
        <MonitorChecks monitors={monitors} selected={[]} />
      </fieldset>
      <EmailNote sends={audience.emailConfigured && recipients > 0}>
        {!audience.emailConfigured
          ? "Email isn't configured here, so nobody is emailed."
          : recipients === 0
            ? "Nobody is subscribed to maintenance emails, so nobody is emailed."
            : `Scheduling emails ${plural(audience.maintenanceSubscribers, "verified subscriber")}${audience.opsEmails ? ` and ${plural(audience.opsEmails, "ops address", "ops addresses")}` : ""}.`}
      </EmailNote>
      <SubmitButton disabled={backwards}>Schedule maintenance</SubmitButton>
    </Form>
  );
}

export function maintenanceRange(startsAt: string, endsAt: string): string {
  const s = utcIsoToZonedLocal(startsAt).replace("T", " ");
  const e = utcIsoToZonedLocal(endsAt);
  // Same day: show only the end time.
  const end = e.slice(0, 10) === s.slice(0, 10) ? e.slice(11) : e.replace("T", " ");
  return `${s} – ${end} Danish time`;
}

/* ───────── Import (recovery) ───────── */

export function ImportNoticeForm({ monitors, email }: { monitors: OpsMonitor[]; email: string }) {
  const [createdAt, setCreatedAt] = useState("");
  const [resolvedAt, setResolvedAt] = useState("");
  const [updateAt, setUpdateAt] = useState("");
  return (
    <details className="rounded-lg border border-line">
      <summary className="cursor-pointer select-none px-4 py-3 text-sm font-medium text-fg-soft">Import a notice with past times (recovery)</summary>
      <Form method="post" className="space-y-3 border-t border-line px-4 pb-4 pt-3">
        <input type="hidden" name="intent" value="import-incident-timeline" />
        <p className="text-xs text-fg-subtle">Inserts a notice with your own timestamps and an optional update. Sends no email.</p>
        <label className={fieldLabel}>
          <span className={labelText}>Title</span>
          <input name="title" required className="mt-1 field" />
        </label>
        <label className={fieldLabel}>
          <span className={labelText}>Report</span>
          <textarea name="body" required rows={5} className="mt-1 field" />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={fieldLabel}>
            <span className={labelText}>Status (current)</span>
            <StatusSelect defaultValue="resolved" />
          </label>
          <label className={fieldLabel}>
            <span className={labelText}>Original author email</span>
            <input name="noticeAuthorEmail" type="email" placeholder={email} className="mt-1 field" />
          </label>
          <DateTimeField name="createdAt" text="Started" value={createdAt} onChange={setCreatedAt} required />
          <DateTimeField name="resolvedAt" text="Resolved (if resolved)" value={resolvedAt} onChange={setResolvedAt} />
        </div>
        <p className="text-xs font-medium text-fg-muted">Optional update</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <DateTimeField name="updateAt" text="At" value={updateAt} onChange={setUpdateAt} />
          {(["updateFrom", "updateTo"] as const).map((n) => (
            <label key={n} className={fieldLabel}>
              <span className={labelText}>{n === "updateFrom" ? "From status" : "To status"}</span>
              <select name={n} className="mt-1 field" defaultValue="">
                <option value="">—</option>
                {MANUAL_INCIDENT_SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {capitalize(s)}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <label className={fieldLabel}>
          <span className={labelText}>Update author email (optional)</span>
          <input name="updateAuthorEmail" type="email" placeholder={email} className="mt-1 field" />
        </label>
        <label className={fieldLabel}>
          <span className={labelText}>Update message</span>
          <textarea name="updateMessage" rows={3} className="mt-1 field" />
        </label>
        <fieldset>
          <legend className={`text-sm ${labelText}`}>Affected monitors (optional)</legend>
          <MonitorChecks monitors={monitors} selected={[]} />
        </fieldset>
        <SubmitButton className={secondaryBtn}>Import notice</SubmitButton>
      </Form>
    </details>
  );
}
