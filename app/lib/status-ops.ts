/**
 * Shared (client + server) types and helpers for the internal status operations pages
 * under `/internal/status-ops`.
 */
import type {
  IncidentReportText,
  ManualIncidentImpact,
  ManualIncidentSeverity,
} from "~/lib/status-manual-incidents";

export const OPS_BASE = "/internal/status-ops";

export type OpsMonitor = { id: string; name: string; url: string };

export type OpsMonitorSource = "builtin" | "env" | "custom";

export type OpsMonitorState = OpsMonitor & {
  method: "GET" | "HEAD" | "POST";
  /** builtin: in code; env: STATUS_CHECK_*_JSON; custom: added here (editable). */
  source: OpsMonitorSource;
  /** Custom monitors only: not checked, not on /status. */
  paused: boolean;
  /** null when the latest snapshot has no result for this monitor yet. */
  ok: boolean | null;
  statusCode: number | null;
  latencyMs: number | null;
  error: string | null;
  /** Recent failure periods, newest first. */
  failures: { startAt: string; endAt: string; rangeLabel: string; summary: string }[];
};

export type OpsIncidentUpdate = {
  index: number;
  at: string;
  atLabel: string;
  from: ManualIncidentSeverity;
  to: ManualIncidentSeverity;
  message: string;
};

export type OpsReportState = "none" | "draft" | "published";

export type OpsIncident = {
  id: string;
  title: string;
  body: string;
  status: ManualIncidentSeverity;
  impact: ManualIncidentImpact | null;
  createdAt: string;
  createdAtLabel: string;
  resolvedAt: string | null;
  resolvedAtLabel: string | null;
  affectedTargetIds: string[];
  updates: OpsIncidentUpdate[];
  archived: boolean;
  archivedAtLabel: string | null;
  editedAtLabel: string | null;
  reportState: OpsReportState;
};

export type OpsReport = IncidentReportText & {
  publishedAtLabel: string | null;
  updatedAtLabel: string;
};

export type OpsMaintenance = {
  id: string;
  title: string;
  summary?: string;
  startsAt: string;
  endsAt: string;
  affectedTargetIds: string[];
};

export type OpsAudience = {
  emailConfigured: boolean;
  incidentSubscribers: number;
  maintenanceSubscribers: number;
  /** STATUS_NOTIFY_OPS_EMAILS, also emailed about maintenance. */
  opsEmails: number;
};

/* ───────── Incident drafts and templates ───────── */

export type IncidentDraft = {
  title: string;
  body: string;
  status: ManualIncidentSeverity;
  impact: ManualIncidentImpact | "";
  monitors: string[];
  /** Danish wall-clock `YYYY-MM-DDTHH:mm`, or "" for "when published". */
  startedAtLocal: string;
};

export const EMPTY_INCIDENT_DRAFT: IncidentDraft = {
  title: "",
  body: "",
  status: "investigating",
  impact: "",
  monitors: [],
  startedAtLocal: "",
};

export const INCIDENT_TEMPLATES: { label: string; draft: Omit<IncidentDraft, "startedAtLocal"> }[] = [
  {
    label: "Dashboard down",
    draft: {
      title: "Intastellar Consents dashboard unavailable",
      body: "The Intastellar Consents dashboard is not loading for some or all users. Consent banners on your sites are not affected and keep working.\n\nWe're investigating and will post an update here.",
      status: "investigating",
      impact: "major",
      monitors: ["consents-login"],
    },
  },
  {
    label: "Delayed analytics",
    draft: {
      title: "Delayed analytics data",
      body: "New analytics events are being collected but are taking longer than usual to appear in reports. No data is lost; reports will catch up once processing is back to normal.\n\nWe'll post an update when the delay has cleared.",
      status: "identified",
      impact: "minor",
      monitors: ["analytics-collect-health"],
    },
  },
  {
    label: "Banner script (CDN)",
    draft: {
      title: "Consent banner script loading slowly or failing",
      body: "The consent banner script (uc.js) is loading slowly or failing for some visitors, so the banner may not appear on your sites.\n\nWe're investigating with our CDN provider and will post an update here.",
      status: "investigating",
      impact: "critical",
      monitors: ["consents-uc"],
    },
  },
  {
    label: "Sign-in problems",
    draft: {
      title: "Problems signing in with Intastellar Accounts",
      body: "Some users can't sign in with Intastellar Accounts, including on partner sites that use \"Sign in with Intastellar\". Users who are already signed in are not affected.\n\nWe're investigating and will post an update here.",
      status: "investigating",
      impact: "major",
      monitors: ["accounts-signin"],
    },
  },
  {
    label: "Spam protection widget",
    draft: {
      title: "Spam protection widget not loading",
      body: "The Intastellar Shield widget is not loading for some visitors, so protected forms may not submit.\n\nWe're investigating and will post an update here.",
      status: "investigating",
      impact: "major",
      monitors: ["shield-widget", "shield-challenge"],
    },
  },
];

export function incidentTemplateForMonitor(id: string) {
  return INCIDENT_TEMPLATES.find((t) => t.draft.monitors.includes(id));
}

export const RESOLVED_UPDATE_TEXT =
  "This is resolved and everything is working normally again. We'll keep monitoring. Sorry for the trouble.";

/** Guidance shown as placeholders in the report editor. */
export const REPORT_PLACEHOLDERS: IncidentReportText = {
  summary:
    "When it started and ended, what users saw, and who was affected. E.g. “From 13:31 to 13:52 UTC, about a third of sign-in attempts failed with an error page.”",
  rootCause: "Why it happened, in plain words. Skip internal names that don't help readers.",
  resolution: "What we did to fix it, and when it was back to normal.",
  prevention: "What we're changing so it doesn't happen again (monitoring, tests, process).",
};

/* ───────── Wording ───────── */

export const STATUS_HINT: Record<ManualIncidentSeverity, string> = {
  investigating: "We know something is wrong and are looking into it.",
  identified: "We know the cause and are working on a fix.",
  monitoring: "A fix is out; we're watching that it holds.",
  resolved: "It's over.",
};

export const DONE_MESSAGE: Record<string, string> = {
  published: "Incident published.",
  edited: "Changes saved. No email was sent.",
  updated: "Status update posted.",
  unchanged: "Nothing changed: same status and no message.",
  archived: "Notice archived; it's no longer on the public page.",
  restored: "Notice restored to the public page.",
  scheduled: "Maintenance scheduled.",
  deleted: "Maintenance window deleted.",
  imported: "Notice imported. No email was sent.",
  "report-draft": "Report saved as a draft. It isn't public.",
  "report-published": "Report published on the status page. No email was sent.",
  "report-deleted": "Report deleted.",
  "monitor-created": "Monitor added. It's checked from the next run (every minute) and appears on /status after that.",
  "monitor-saved": "Monitor saved.",
  "monitor-paused": "Monitor paused. It isn't checked or shown on /status until you resume it.",
  "monitor-resumed": "Monitor resumed.",
  "monitor-deleted": "Monitor deleted.",
};

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

export function capitalize(s: string) {
  return s ? s[0]!.toUpperCase() + s.slice(1) : s;
}

export function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      // Letters that don't decompose to ASCII (å does: a + ring).
      .replace(/æ/g, "ae")
      .replace(/ø/g, "o")
      .replace(/ß/g, "ss")
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
  );
}

/** e.g. "Database upgrade" starting 1 May 2026 → "database-upgrade-2026-05-01". */
export function maintenanceIdFrom(title: string, startsAtLocal: string): string {
  const date = startsAtLocal.slice(0, 10);
  const base = slugify(title)
    .slice(0, 63 - (date ? date.length + 1 : 0))
    .replace(/-+$/, "");
  return [base || "maintenance", date].filter(Boolean).join("-");
}

/** e.g. "Billing API" → "billing-api". */
export function monitorIdFrom(name: string): string {
  return slugify(name).slice(0, 63).replace(/-+$/, "");
}

/** What "Test" returns (the same check the cron runs). */
export type MonitorTestResult = { ok: boolean; statusCode: number | null; latencyMs: number; error: string | null; url: string };

export function incidentEmailText(a: OpsAudience, verb = "Publishing"): { sends: boolean; text: string } {
  if (!a.emailConfigured) return { sends: false, text: "Email isn't configured here, so nobody is emailed." };
  if (a.incidentSubscribers === 0) return { sends: false, text: "Nobody is subscribed to incident emails yet, so nobody is emailed." };
  return { sends: true, text: `${verb} emails ${plural(a.incidentSubscribers, "verified subscriber")} (incident alerts).` };
}

/** Child routes' `meta` replaces the layout's, so every page repeats `noindex`. */
export function opsMeta(title?: string) {
  return [
    { title: `${title ? `${title} · ` : ""}Status operations · inta.dev` },
    { name: "robots", content: "noindex, nofollow" },
  ];
}
