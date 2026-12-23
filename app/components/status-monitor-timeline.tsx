import { interpolate } from "~/lib/i18n/messages";
import type { StatusPageCopy } from "~/lib/status-page-copy";
import type { StatusTimelinePoint } from "~/lib/status-history.server";

type Props = {
  points: StatusTimelinePoint[];
  liveSingleCheck?: boolean;
  copy: StatusPageCopy;
};

function barClass(b: StatusTimelinePoint): string {
  if (b.runs === 0) return "bg-subtle";
  switch (b.segmentKind) {
    case "up":
      return "bg-emerald-500 dark:bg-emerald-500/90";
    case "maintenance":
      return "bg-sky-500";
    case "operator_notice":
      return "bg-amber-400";
    case "probe_down":
      // A single failed run in a busy slice is shown lighter than a slice that was mostly down.
      return b.flagged / b.runs < 0.25 ? "bg-red-400/80 dark:bg-red-500/70" : "bg-red-600 dark:bg-red-500";
    default: {
      const _exhaustive: never = b.segmentKind;
      return _exhaustive;
    }
  }
}

/**
 * One monitor's history as a row of bars (oldest left, newest right), sliced on the server. Each
 * bar is coloured by the worst state in its slice; hover for the period and how many checks were
 * not clear.
 */
export function StatusMonitorTimeline({ points, liveSingleCheck, copy }: Props) {
  if (points.every((p) => p.runs === 0)) {
    return <p className="mt-3 text-xs text-fg-subtle">{copy.timelineNoHistory}</p>;
  }

  const total = points.reduce((n, p) => n + p.runs, 0);
  const flagged = points.reduce((n, p) => n + p.flagged, 0);
  const clear = total - flagged;

  function tooltip(b: StatusTimelinePoint): string {
    if (b.runs === 0) return copy.timelineBucketEmpty;
    const vars = { from: b.checkedAtLabel, to: b.toLabel, total: b.runs, failed: b.flagged };
    return interpolate(b.flagged ? copy.timelineBucketIssues : copy.timelineBucketOk, vars);
  }

  return (
    <div className="mt-4">
      {liveSingleCheck ? (
        <p className="mb-1.5 text-xs text-fg-subtle">{copy.timelineCurrentCheckDev}</p>
      ) : null}
      <div
        className="flex h-8 items-stretch gap-[2px]"
        role="img"
        aria-label={interpolate(copy.timelineAriaSummary, {
          n: total,
          clear,
          flagged,
        })}
      >
        {points.map((b, i) => (
          <span
            key={i}
            title={tooltip(b)}
            className={`min-w-0 flex-1 rounded-[2px] transition-opacity hover:opacity-70 ${barClass(b)}`}
          />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] tabular-nums text-fg-faint">
        <span>{points[0]!.checkedAtLabel}</span>
        <span>{copy.timelineNow}</span>
      </div>
    </div>
  );
}

/** Share of checks that were fully clear, for a monitor's own uptime figure. */
export function monitorUptimePercent(points: StatusTimelinePoint[]): number | null {
  const total = points.reduce((n, p) => n + p.runs, 0);
  if (total === 0) return null;
  return ((total - points.reduce((n, p) => n + p.flagged, 0)) / total) * 100;
}
