import { interpolate } from "~/lib/i18n/messages";
import type { StatusPageCopy } from "~/lib/status-page-copy";
import type { StatusTimelinePoint } from "~/lib/status-history.server";

type Props = {
  points: StatusTimelinePoint[];
  label: string;
  copy: StatusPageCopy;
};

/**
 * Sparkline of `latencyMs` across stored cron runs (oldest left). Ignores points without latency.
 */
export function StatusLatencyTrend({ points, label, copy }: Props) {
  const withLatency = points.filter(
    (p): p is StatusTimelinePoint & { latencyMs: number } =>
      typeof p.latencyMs === "number" && Number.isFinite(p.latencyMs),
  );

  if (withLatency.length < 2) {
    return <p className="mt-3 text-xs text-fg-subtle">{copy.latencyNeedsTwoRuns}</p>;
  }

  const values = withLatency.map((p) => p.latencyMs);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const latest = values[values.length - 1]!;
  const span = Math.max(max - min, 1);
  const w = 720;
  const h = 40;
  const pad = 2;
  const innerW = w - pad * 2;
  const innerH = h - pad * 2;
  const n = withLatency.length;
  const xy = values.map((v, i) => {
    const x = pad + (innerW * i) / (n - 1);
    const y = pad + innerH - ((v - min) / span) * innerH;
    return `${x.toFixed(1)} ${y.toFixed(1)}`;
  });
  const line = `M${xy.join(" L")}`;
  const area = `${line} L${(w - pad).toFixed(1)} ${h - pad} L${pad} ${h - pad} Z`;

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 text-[11px] tabular-nums">
        <span className="font-medium text-fg-subtle">{copy.latencyHeading}</span>
        <span className="text-fg-faint">
          {copy.latencyMin} <span className="text-fg-muted">{min} ms</span>
          <span className="mx-1.5">·</span>
          {copy.latencyMax} <span className="text-fg-muted">{max} ms</span>
          <span className="mx-1.5">·</span>
          {copy.latencyLatest} <span className="font-medium text-fg-soft">{latest} ms</span>
        </span>
      </div>
      <svg
        className="mt-1 h-10 w-full text-accent"
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={interpolate(copy.latencyAriaTrend, { label, min, max, n })}
      >
        <path d={area} className="fill-current opacity-[0.12]" />
        <path
          d={line}
          fill="none"
          className="stroke-current"
          strokeWidth={1.25}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}
