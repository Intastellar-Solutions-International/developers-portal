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
    return (
      <p className="mt-2 text-xs text-fg-subtle">
        {copy.latencyNeedsTwoRuns}
      </p>
    );
  }

  const values = withLatency.map((p) => p.latencyMs);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 1);
  const w = 720;
  const h = 44;
  const pad = 4;
  const innerW = w - pad * 2;
  const innerH = h - pad * 2;
  const n = withLatency.length;
  const pts = withLatency.map((p, i) => {
    const x = pad + (n === 1 ? innerW / 2 : (innerW * i) / (n - 1));
    const y =
      pad + innerH - ((p.latencyMs - min) / span) * innerH || pad + innerH / 2;
    return { x, y, p };
  });
  const d = pts.map((o, i) => `${i === 0 ? "M" : "L"}${o.x.toFixed(1)} ${o.y.toFixed(1)}`).join(" ");

  return (
    <div className="mt-3">
      <p className="mb-1 text-[0.65rem] font-medium uppercase tracking-wide text-fg-faint">
        {interpolate(copy.latencyResponseTime, { label })}
      </p>
      <div className="flex w-full flex-wrap items-end gap-3">
        <svg
          className="h-11 w-full flex-1 text-accent"
          width={w}
          height={h}
          viewBox={`0 0 ${w} ${h}`}
          role="img"
          aria-label={interpolate(copy.latencyAriaTrend, {
            label,
            min,
            max,
            n,
          })}
        >
          <line
            x1={pad}
            y1={h - pad}
            x2={w - pad}
            y2={h - pad}
            className="stroke-line"
            strokeWidth={1}
          />
          <path
            d={d}
            fill="none"
            className="stroke-current"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <div className="text-[0.7rem] leading-tight text-fg-subtle">
          <div>
            <span className="text-fg-faint">
              {copy.latencyMin}{" "}
            </span>
            {min} ms
          </div>
          <div>
            <span className="text-fg-faint">
              {copy.latencyMax}{" "}
            </span>
            {max} ms
          </div>
          <div>
            <span className="text-fg-faint">
              {copy.latencyLatest}{" "}
            </span>
            {withLatency[withLatency.length - 1]!.latencyMs} ms
          </div>
        </div>
      </div>
    </div>
  );
}
