/** Shared types/constants (safe for client + server). Server-only DB code lives in `status-manual-incidents.server.ts`. */

export const MANUAL_INCIDENT_SEVERITIES = [
  "investigating",
  "identified",
  "monitoring",
  "resolved",
] as const;

export type ManualIncidentSeverity = (typeof MANUAL_INCIDENT_SEVERITIES)[number];

/**
 * How bad an incident is, separate from its status (where we are in handling it). Optional:
 * notices from before impact levels existed have none.
 */
export const MANUAL_INCIDENT_IMPACTS = ["minor", "major", "critical"] as const;

export type ManualIncidentImpact = (typeof MANUAL_INCIDENT_IMPACTS)[number];

export function isManualIncidentImpact(v: unknown): v is ManualIncidentImpact {
  return typeof v === "string" && (MANUAL_INCIDENT_IMPACTS as readonly string[]).includes(v);
}

/** Field limits shared by the ops form and the server. */
export const MANUAL_INCIDENT_TITLE_MAX = 200;
export const MANUAL_INCIDENT_BODY_MAX = 20000;

/** Email payload after a persisted operator-notice update (server → notify dispatch). */
export type ManualIncidentUpdateNotifyPayload = {
  title: string;
  body: string;
  fromSeverity: ManualIncidentSeverity;
  toSeverity: ManualIncidentSeverity;
  affectedTargetIds?: string[];
  updateMessage: string;
};

/** Public shape: no author address (it was scraped from the page); posts read "the Intastellar team". */
export type ManualIncidentUpdatePublic = {
  at: string;
  atLabel: string;
  fromSeverity: ManualIncidentSeverity;
  toSeverity: ManualIncidentSeverity;
  /** Trimmed operator note (may be empty if only severity changed). */
  message: string;
};

/** Sections of a post-incident report, in display order. */
export const INCIDENT_REPORT_FIELDS = ["summary", "rootCause", "resolution", "prevention"] as const;
export type IncidentReportField = (typeof INCIDENT_REPORT_FIELDS)[number];
export const INCIDENT_REPORT_FIELD_MAX = 10000;
export type IncidentReportText = Record<IncidentReportField, string>;

/** Only published reports reach the public page. */
export type IncidentReportPublic = IncidentReportText & {
  publishedAt: string;
  publishedAtLabel: string;
};

export type ManualIncidentPublic = {
  id: string;
  title: string;
  body: string;
  severity: ManualIncidentSeverity;
  createdAt: string;
  createdAtLabel: string;
  impact?: ManualIncidentImpact;
  resolvedAt: string | null;
  resolvedAtLabel: string | null;
  /** Monitor IDs from status targets (may be empty). */
  affectedTargetIds: string[];
  /** Human-readable monitor names aligned with `affectedTargetIds`. */
  affectedLabels: string[];
  /** Newest-first timeline of status changes / notes from operators. */
  updates: ManualIncidentUpdatePublic[];
  /** Published post-incident report, if any. */
  report?: IncidentReportPublic;
};
