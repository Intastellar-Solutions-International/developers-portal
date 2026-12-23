import { interpolate } from "~/lib/i18n/messages";
import type { StatusPageCopy } from "~/lib/status-page-copy";
import type {
  StatusTimelinePoint,
  StatusTimelineSegmentKind,
} from "~/lib/status-history.server";

type Props = {
  points: StatusTimelinePoint[];
  liveSingleCheck?: boolean;
  copy: StatusPageCopy;
};

/** Bars per monitor. Thousands of runs at one segment each read as a solid strip. */
const BUCKETS = 60;

/** Worst state wins a bucket. */
const SEVERITY: Record<StatusTimelineSegmentKind, number> = {
  up: 0,
  maintenance: 1,
  operator_notice: 2,
  probe_down: 3,
};

type Bucket = {
  points: StatusTimelinePoint[];
  worst: StatusTimelineSegmentKind;
  flagged: number;
};

/** Splits the stored runs into equal time slices, oldest first. */
function toBuckets(points: StatusTimelinePoint[]): Bucket[] {
  const buckets: Bucket[] = Array.from({ length: BUCKETS }, () => ({
    points: [],
    worst: "up",
    flagged: 0,
  }));
  const t0 = Date.parse(points[0]!.checkedAt);
  const span = Math.max(Date.parse(points[points.length - 1]!.checkedAt) - t0, 1);
  for (const p of points) {
    const i = Math.min(BUCKETS - 1, Math.floor(((Date.parse(p.checkedAt) - t0) / span) * BUCKETS));
    const b = buckets[i]!;
    b.points.push(p);
    if (p.segmentKind !== "up") b.flagged++;
    if (SEVERITY[p.segmentKind] > SEVERITY[b.worst]) b.worst = p.segmentKind;
  }
  return buckets;
}

function barClass(b: Bucket): string {
  if (b.points.length === 0) return "bg-subtle";
  switch (b.worst) {
    case "up":
      return "bg-emerald-500 dark:bg-emerald-500/90";
    case "maintenance":
      return "bg-sky-500";
    case "operator_notice":
      return "bg-amber-400";
    case "probe_down":
      // A single failed run in a busy slice is shown lighter than a slice that was mostly down.
      return b.flagged / b.points.length < 0.25 ? "bg-red-400/80 dark:bg-red-500/70" : "bg-red-600 dark:bg-red-500";
    default: {
      const _exhaustive: never = b.worst;
      return _exhaustive;
    }
  }
}

/**
 * Recent runs of one monitor as a row of bars (oldest left, newest right). Each bar is a time
 * slice coloured by the worst state in it; hover for the period and how many runs were not clear.
 */
export function StatusMonitorTimeline({ points, liveSingleCheck, copy }: Props) {
  if (points.length === 0) {
    return <p className="mt-3 text-xs text-fg-subtle">{copy.timelineNoHistory}</p>;
  }

  const clear = points.filter((p) => p.segmentKind === "up").length;
  const flagged = points.length - clear;
  const buckets = toBuckets(points);

  function tooltip(b: Bucket): string {
    if (b.points.length === 0) return copy.timelineBucketEmpty;
    const vars = {
      from: b.points[0]!.checkedAtLabel,
      to: b.points[b.points.length - 1]!.checkedAtLabel,
      total: b.points.length,
      failed: b.flagged,
    };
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
          n: points.length,
          clear,
          flagged,
        })}
      >
        {buckets.map((b, i) => (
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

/** Share of runs that were fully clear, for a monitor's own uptime figure. */
export function monitorUptimePercent(points: StatusTimelinePoint[]): number | null {
  if (points.length === 0) return null;
  return (points.filter((p) => p.segmentKind === "up").length / points.length) * 100;
}
