import { INCIDENT_REPORT_FIELDS, type IncidentReportField, type IncidentReportPublic, type ManualIncidentImpact, type ManualIncidentPublic } from "~/lib/status-manual-incidents";
import type { StatusPageCopy } from "~/lib/status-page-copy";
import { interpolate } from "~/lib/i18n/messages";

function severityClass(
  s: ManualIncidentPublic["severity"],
): string {
  switch (s) {
    case "investigating":
      return "bg-amber-100 text-amber-950 dark:bg-amber-950/50 dark:text-amber-100";
    case "identified":
      return "bg-orange-100 text-orange-950 dark:bg-orange-950/50 dark:text-orange-100";
    case "monitoring":
      return "bg-sky-100 text-sky-950 dark:bg-sky-950/50 dark:text-sky-100";
    case "resolved":
      return "bg-emerald-100 text-emerald-950 dark:bg-emerald-950/50 dark:text-emerald-100";
    default:
      return "bg-subtle text-fg";
  }
}

function severityLabel(
  copy: StatusPageCopy,
  s: ManualIncidentPublic["severity"],
): string {
  switch (s) {
    case "investigating":
      return copy.manualSeverityInvestigating;
    case "identified":
      return copy.manualSeverityIdentified;
    case "monitoring":
      return copy.manualSeverityMonitoring;
    case "resolved":
      return copy.manualSeverityResolved;
    default:
      return s;
  }
}

const IMPACT_CLASS: Record<ManualIncidentImpact, string> = {
  minor: "border-line-strong text-fg-muted",
  major: "border-orange-300 text-orange-800 dark:border-orange-800 dark:text-orange-200",
  critical: "border-red-300 text-red-700 dark:border-red-800 dark:text-red-300",
};

function impactLabel(copy: StatusPageCopy, i: ManualIncidentImpact): string {
  return i === "critical" ? copy.manualImpactCritical : i === "major" ? copy.manualImpactMajor : copy.manualImpactMinor;
}

function reportFieldLabel(copy: StatusPageCopy, f: IncidentReportField): string {
  return {
    summary: copy.manualReportSummary,
    rootCause: copy.manualReportRootCause,
    resolution: copy.manualReportResolution,
    prevention: copy.manualReportPrevention,
  }[f];
}

export function IncidentReport({ report, copy, open }: { report: IncidentReportPublic; copy: StatusPageCopy; open?: boolean }) {
  return (
    <details className="group mt-3 rounded-lg border border-line bg-surface-muted" open={open}>
      <summary className="flex cursor-pointer select-none flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-3 py-2 text-sm font-medium text-fg">
        {copy.manualReportHeading}
        <span className="text-xs font-normal text-fg-subtle">{interpolate(copy.manualReportPublished, { atLabel: report.publishedAtLabel })}</span>
      </summary>
      <div className="space-y-3 border-t border-line px-3 py-3">
        {INCIDENT_REPORT_FIELDS.filter((f) => report[f].trim()).map((f) => (
          <div key={f}>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">{reportFieldLabel(copy, f)}</h3>
            <p className="mt-1 whitespace-pre-wrap text-sm text-fg-muted">{report[f]}</p>
          </div>
        ))}
      </div>
    </details>
  );
}

type Props = {
  incidents: ManualIncidentPublic[];
  copy: StatusPageCopy;
  /** Expand reports (ops preview). */
  reportsOpen?: boolean;
};

export function StatusManualIncidents({ incidents, copy, reportsOpen }: Props) {
  if (incidents.length === 0) return null;

  return (
    <section className="mt-10" aria-labelledby="status-manual-incidents-heading">
      <h2
        id="status-manual-incidents-heading"
        className="text-lg font-semibold text-fg"
      >
        {copy.manualNoticesHeading}
      </h2>
      <p className="mt-1 text-sm text-fg-muted">
        {copy.manualNoticesIntro}
      </p>
      <ul className="mt-4 divide-y divide-line rounded-lg border border-line">
        {incidents.map((ev) => (
          <li key={ev.id} className="px-4 py-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="text-base font-medium text-fg">
                  {ev.title}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-fg-muted">
                  {ev.body}
                </p>
                {ev.updates.length > 0 ? (
                  <div className="mt-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">
                      {copy.manualUpdatesHeading}
                    </p>
                    <ul className="mt-2 space-y-3 border-l-2 border-line pl-3">
                      {ev.updates.map((u, i) => (
                        <li key={`${u.at}-${i}`}>
                          <p className="text-xs text-fg-subtle">
                            {interpolate(copy.manualUpdateMeta, { atLabel: u.atLabel })}
                            {u.fromSeverity !== u.toSeverity ? (
                              <>
                                {" "}
                                · {severityLabel(copy, u.fromSeverity)} →{" "}
                                {severityLabel(copy, u.toSeverity)}
                              </>
                            ) : null}
                          </p>
                          {u.message.trim() ? (
                            <p className="mt-1 whitespace-pre-wrap text-sm text-fg-muted">
                              {u.message}
                            </p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {ev.report ? <IncidentReport report={ev.report} copy={copy} open={reportsOpen} /> : null}
                {ev.affectedLabels.length > 0 ? (
                  <p className="mt-2 text-xs text-fg-subtle">
                    <span className="font-medium text-fg-muted">
                      {copy.affectedMonitorsLabel}:{" "}
                    </span>
                    {ev.affectedLabels.join(", ")}
                  </p>
                ) : null}
                <p className="mt-2 text-xs text-fg-subtle">
                  {copy.manualPostedBy}{" "}
                  ·{" "}
                  <time dateTime={ev.createdAt}>{ev.createdAtLabel}</time>
                  {ev.resolvedAt && ev.resolvedAtLabel ? (
                    <>
                      {" "}
                      · {copy.manualResolvedPrefix}{" "}
                      <time dateTime={ev.resolvedAt}>{ev.resolvedAtLabel}</time>
                    </>
                  ) : null}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-1.5 sm:flex-col sm:items-end">
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${severityClass(ev.severity)}`}
                >
                  {severityLabel(copy, ev.severity)}
                </span>
                {ev.impact ? (
                  <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${IMPACT_CLASS[ev.impact]}`}>
                    {impactLabel(copy, ev.impact)}
                  </span>
                ) : null}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
