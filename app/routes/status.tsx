import { useState } from "react";
import { useLoaderData } from "react-router";

import type { Route } from "./+types/status";
import { StatusIncidentLog } from "~/components/status-incident-log";
import { StatusManualIncidents } from "~/components/status-manual-incidents";
import {
  StatusDeploySection,
  StatusMaintenanceSection,
  StatusTrustSection,
} from "~/components/status-page-extras";
import { StatusSubscribeSection } from "~/components/status-subscribe-section";
import { StatusUptimeBadgeModal } from "~/components/status-uptime-badge-modal";
import { StatusLatencyTrend } from "~/components/status-latency-trend";
import {
  StatusMonitorTimeline,
  monitorUptimePercent,
} from "~/components/status-monitor-timeline";
import { resolveLocaleFromRequest } from "~/lib/i18n/resolve-locale.server";
import { interpolate, translatePath } from "~/lib/i18n/messages";
import {
  buildStatusPageCopyTemplates,
  finalizeStatusPageCopy,
  resolveStatusPageCopy,
  type StatusPageCopy,
} from "~/lib/status-page-copy";
import { isMongoConfigured } from "~/lib/mongodb.server";
import {
  formatDateTimeMediumUtc,
  formatDateTimeShortUtc,
} from "~/lib/format-datetime";
import {
  getRecentStatusIncidentsByTarget,
  getStatusHistoryMaxRowsCap,
  getStatusHistoryWindowHours,
  getStatusTimelines,
  getStoredOverallUptime,
  type StatusIncident,
  type StatusTimelinePoint,
} from "~/lib/status-history.server";
import { defaultProbeRegionDisplayName } from "~/lib/status-probe-region-display";
import {
  resolveRegionalSlices,
  type StatusProbeResult,
  type StatusRegionalSlice,
} from "~/lib/status-probe-result";
import { overallOk, runStatusProbes } from "~/lib/status-probe.server";
import { alignSnapshotWithTargets, getLatestStatusSnapshot } from "~/lib/status-snapshot.server";
import { getStatusDeployPublic } from "~/lib/status-deploy.server";
import { listFutureMaintenanceWindowsFromMongo } from "~/lib/status-maintenance-db.server";
import { getPublicMaintenanceWindows } from "~/lib/status-maintenance.server";
import { listManualIncidentsPublic } from "~/lib/status-manual-incidents.server";
import { isStatusEmailConfigured } from "~/lib/status-notify-email.server";
import { absoluteUrl } from "~/lib/site";
import {
  uptimePercentHeadlineClass,
  uptimePercentTier,
} from "~/lib/status-uptime-tier";
import {
  getConfiguredProbeRegionLabels,
  probeRegionFromEnv,
} from "~/lib/status-probe-regions.server";
import { getStatusTargets, refreshStatusTargets } from "~/lib/status-targets.server";

const NOTIFY_FLASH = new Set([
  "verified",
  "unsubscribed",
  "verify_missing",
  "verify_invalid",
  "unsub_missing",
  "unsub_invalid",
]);

/** Co-located with the status route so SSR and the client never disagree on this subtree via split chunks. */
function StatusPageRegionalLatency({
  regions,
  regionLabels,
  copy,
  className = "",
  alignEnd = false,
}: {
  regions: Record<string, StatusRegionalSlice>;
  regionLabels: Record<string, string>;
  copy: StatusPageCopy;
  className?: string;
  alignEnd?: boolean;
}) {
  const entries = Object.entries(regions).sort(([a], [b]) => a.localeCompare(b));
  if (entries.length === 0) return null;

  return (
    <div className={`mt-2 ${className}`.trim()}>
      <p
        className={`text-[0.65rem] font-medium uppercase tracking-wide text-fg-faint ${alignEnd ? "sm:text-right": ""}`}
      >
        {copy.latencyByRegionCaption}
      </p>
      <ul
        className={`mt-1.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs ${alignEnd ? "sm:justify-end" : ""}`}
      >
        {entries.map(([regionId, s]) => {
          const label =
            regionLabels[regionId] ?? defaultProbeRegionDisplayName(regionId);
          return (
            <li
              key={regionId}
              className="tabular-nums text-fg-muted"
            >
              <span className="font-medium text-fg-soft">
                {label}
              </span>
              <span className="mx-1.5 text-fg-faint">·</span>
              <span
                className={
                  s.ok
                    ? "font-medium text-emerald-700 dark:text-emerald-400"
                    : "font-medium text-red-600 dark:text-red-400"
                }
              >
                {s.latencyMs} ms
              </span>
              {!s.ok && s.error ? (
                <span className="ml-1 text-red-600/90 dark:text-red-400/90">
                  ({s.error})
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function formatPercent(p: number): string {
  return p % 1 === 0 || p >= 99.95 ? `${Math.round(p)}%` : `${p.toFixed(1)}%`;
}

/** Lives in this route module so SSR and the client share one HMR graph (avoids stale `status-monitor-*` chunks). */
/** A monitor added since the last cron run: listed straight away, without data yet. */
function StatusPendingMonitorRow({ m, copy }: { m: { id: string; name: string; url: string }; copy: StatusPageCopy }) {
  return (
    <li className="px-5 py-5 sm:px-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span aria-hidden="true" className="mt-[7px] size-2.5 shrink-0 rounded-full bg-fg-faint/40 ring-4 ring-fg-faint/10" />
          <div className="min-w-0">
            <h3 className="font-medium text-fg">{m.name}</h3>
            <p className="mt-0.5 truncate text-xs text-fg-subtle" title={m.url}>
              {m.url.replace(/^https?:\/\//, "")}
            </p>
          </div>
        </div>
        <p className="shrink-0 text-right text-xs text-fg-subtle">{copy.monitorPending}</p>
      </div>
    </li>
  );
}

function StatusMonitorRow({
  r,
  points,
  source,
  copy,
  probeEnvRegionId,
  probeRegionLabels,
}: {
  r: StatusProbeResult;
  points: StatusTimelinePoint[];
  source: "mongodb" | "live" | "none";
  copy: StatusPageCopy;
  probeEnvRegionId: string | null;
  probeRegionLabels: Record<string, string>;
}) {
  const { regions: regionalMap, synthesized } = resolveRegionalSlices(
    r,
    probeEnvRegionId ?? "primary",
  );
  const rowRegionLabels = {
    ...probeRegionLabels,
    ...(synthesized && !probeEnvRegionId
      ? { primary: copy.latencyDefaultRegionLabel }
      : {}),
  };
  /** One probe location only repeats the latency shown beside the status. */
  const showRegions = Object.keys(regionalMap).length > 1;
  const uptime = source === "mongodb" ? monitorUptimePercent(points) : null;

  return (
    <li className="px-5 py-5 sm:px-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className={`mt-[7px] size-2.5 shrink-0 rounded-full ring-4 ${
              r.ok ? "bg-emerald-500 ring-emerald-500/15" : "bg-red-500 ring-red-500/20"
            }`}
          />
          <div className="min-w-0">
            <h3 className="font-medium text-fg">{r.name}</h3>
            <p className="mt-0.5 truncate text-xs text-fg-subtle" title={r.url}>
              {r.url.replace(/^https?:\/\//, "")}
            </p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          {uptime != null ? (
            <p
              className={`text-sm font-semibold tabular-nums ${uptimePercentHeadlineClass[uptimePercentTier(uptime)]}`}
            >
              {formatPercent(uptime)}{" "}
              <span className="font-normal text-fg-subtle">{copy.uptimeWord}</span>
            </p>
          ) : null}
          <p className="mt-0.5 text-xs tabular-nums text-fg-subtle">
            <span className={r.ok ? "" : "font-medium text-red-600 dark:text-red-400"}>
              {r.ok && r.statusCode != null && (r.statusCode < 200 || r.statusCode > 299)
                ? // Passing with an expected error answer (e.g. a backend refusing a test key):
                  // "HTTP 401" would read as a fault.
                  copy.monitorRespondingAsExpected
                : r.statusCode != null
                  ? interpolate(copy.httpStatus, { code: r.statusCode })
                  : copy.noResponse}
            </span>
            <span className="mx-1.5 text-fg-faint">·</span>
            {r.latencyMs} ms
          </p>
        </div>
      </div>
      {r.error ? (
        <p className="mt-2 rounded-md bg-red-500/10 px-3 py-1.5 text-sm text-red-700 dark:text-red-300">
          {r.error}
        </p>
      ) : null}
      <StatusMonitorTimeline
        points={points}
        liveSingleCheck={source === "live"}
        copy={copy}
      />
      <StatusLatencyTrend points={points} label={r.name} copy={copy} />
      {showRegions ? (
        <StatusPageRegionalLatency
          regions={regionalMap}
          regionLabels={rowRegionLabels}
          copy={copy}
          className="mt-3"
        />
      ) : null}
    </li>
  );
}

/** Check mark or exclamation in the summary circle. */
function StatusGlyph({ ok }: { ok: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
      {ok ? (
        <path d="M5 12.5l4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M12 7v6m0 4h.01" strokeLinecap="round" />
      )}
    </svg>
  );
}

export async function loader({ request }: Route.LoaderArgs) {
  await refreshStatusTargets();
  const locale = resolveLocaleFromRequest(request);
  const reqUrl = new URL(request.url);
  const notifyParam = reqUrl.searchParams.get("notify") ?? "";
  const notifyFlash = NOTIFY_FLASH.has(notifyParam)
    ? (notifyParam as
        | "verified"
        | "unsubscribed"
        | "verify_missing"
        | "verify_invalid"
        | "unsub_missing"
        | "unsub_invalid")
    : null;
  const targetList = getStatusTargets();
  const targetNames = Object.fromEntries(
    targetList.map((t) => [t.id, t.name] as const),
  );

  const stored = alignSnapshotWithTargets(await getLatestStatusSnapshot(), targetList);
  let snapshot = stored.snapshot;
  /** Configured monitors without a stored result yet (added since the last cron run). */
  const pendingMonitors = stored.pending;
  let source: "mongodb" | "live" | "none" = snapshot ? "mongodb" : "none";

  if (!snapshot && process.env.NODE_ENV !== "production") {
    const results = await runStatusProbes(targetList);
    snapshot = {
      checkedAt: new Date().toISOString(),
      overallOk: overallOk(results),
      results,
    };
    source = "live";
  }

  const timelines: Record<string, StatusTimelinePoint[]> = {};
  let incidentsByTarget: Record<string, StatusIncident[]> = {};
  let monitorOrder: string[] = [];
  let checkedAtLabel: string | null = null;
  const historyWindowHours = getStatusHistoryWindowHours();
  const historyMaxRowsCap = getStatusHistoryMaxRowsCap();
  const mongoConfigured = isMongoConfigured();
  const subscribeEmailAvailable =
    mongoConfigured && isStatusEmailConfigured();
  const [mongoMaint, deploy, manualIncidents] = await Promise.all([
    mongoConfigured ? listFutureMaintenanceWindowsFromMongo() : Promise.resolve([]),
    getStatusDeployPublic(),
    mongoConfigured ? listManualIncidentsPublic(25) : Promise.resolve([]),
  ]);
  const maintenance = getPublicMaintenanceWindows(
    formatDateTimeMediumUtc,
    { mongoWindows: mongoMaint },
  );

  type UptimePayload =
    | {
        variant: "stored";
        percent: number;
        totalRuns: number;
        passedRuns: number;
      }
    | { variant: "dev"; percent: number };
  let uptime: UptimePayload | null = null;
  let uptimeNarrativeHours = historyWindowHours;
  /** Hours the timelines actually cover, for their "last …" label (not the configured window). */
  let timelineHours = historyWindowHours;

  if (snapshot) {
    checkedAtLabel = formatDateTimeMediumUtc(snapshot.checkedAt);
    // Configuration order, new monitors included.
    monitorOrder = targetList.map((t) => t.id);
    const ids = monitorOrder;
    if (source === "mongodb") {
      const [tl, incidents, u] = await Promise.all([
        getStatusTimelines(ids),
        getRecentStatusIncidentsByTarget(ids, 25),
        getStoredOverallUptime(),
      ]);
      Object.assign(timelines, tl.bars);
      if (tl.spanHours > 0) timelineHours = tl.spanHours;
      incidentsByTarget = incidents;
      if (u) {
        uptimeNarrativeHours = u.displayWindowHours;
        uptime = {
          variant: "stored",
          percent: u.percent,
          totalRuns: u.totalRuns,
          passedRuns: u.passedRuns,
        };
      }
    } else {
      const iso = snapshot.checkedAt;
      const tip = formatDateTimeShortUtc(iso);
      for (const r of snapshot.results) {
        timelines[r.id] = [
          {
            ok: r.ok,
            segmentKind: r.ok ? "up" : "probe_down",
            checkedAt: iso,
            checkedAtLabel: tip,
            toLabel: tip,
            runs: 1,
            flagged: r.ok ? 0 : 1,
            latencyMs: r.latencyMs,
          },
        ];
      }
      uptime = {
        variant: "dev",
        percent: snapshot.overallOk ? 100 : 0,
      };
    }
  }

  const copy = finalizeStatusPageCopy(
    buildStatusPageCopyTemplates(locale),
    historyWindowHours,
    historyMaxRowsCap,
    locale,
    { uptimeNarrativeHours, timelineHours },
  );

  const incidentLogHasEntries = Object.values(incidentsByTarget).some(
    (rows) => rows.length > 0,
  );

  const probeRegionLabels = getConfiguredProbeRegionLabels();
  const probeEnvRegionId = probeRegionFromEnv();

  return {
    locale,
    copy,
    snapshot,
    source,
    mongoConfigured,
    timelines,
    checkedAtLabel,
    incidentsByTarget,
    monitorOrder,
    pendingMonitors: source === "mongodb" ? pendingMonitors : [],
    incidentLogHasEntries,
    targetNames,
    uptime,
    maintenance,
    deploy,
    manualIncidents,
    feedUrl: absoluteUrl("/api/status/feed.xml"),
    notifyFlash,
    subscribeEmailAvailable,
    probeRegionLabels,
    probeEnvRegionId,
  };
}

export function meta({ data, loaderData }: Route.MetaArgs) {
  const payload = loaderData ?? data;
  const locale = payload?.locale ?? "en";
  const feedHref = absoluteUrl("/api/status/feed.xml");
  return [
    { title: translatePath(locale, "status.metaTitle") },
    {
      name: "description",
      content: translatePath(locale, "status.metaDescription"),
    },
    {
      tagName: "link",
      rel: "alternate",
      type: "application/rss+xml",
      title: translatePath(locale, "status.subscribeRssTitle"),
      href: feedHref,
    },
  ];
}

export default function StatusPage() {
  const [embedModalOpen, setEmbedModalOpen] = useState(false);
  const {
    locale,
    copy: copyFromLoader,
    snapshot,
    source,
    mongoConfigured,
    timelines,
    checkedAtLabel,
    incidentsByTarget,
    monitorOrder,
    pendingMonitors,
    incidentLogHasEntries,
    targetNames,
    uptime,
    maintenance,
    deploy,
    manualIncidents,
    feedUrl,
    notifyFlash,
    subscribeEmailAvailable,
    probeRegionLabels,
    probeEnvRegionId = null,
  } = useLoaderData<typeof loader>();
  const copy = resolveStatusPageCopy(locale, copyFromLoader);

  const notifyFlashMessage =
    notifyFlash === "verified"
      ? copy.notifyFlashVerified
      : notifyFlash === "unsubscribed"
        ? copy.notifyFlashUnsubscribed
        : notifyFlash === "verify_missing"
          ? copy.notifyFlashVerifyMissing
          : notifyFlash === "verify_invalid"
            ? copy.notifyFlashVerifyInvalid
            : notifyFlash === "unsub_missing"
              ? copy.notifyFlashUnsubMissing
              : notifyFlash === "unsub_invalid"
                ? copy.notifyFlashUnsubInvalid
                : null;

  const ok = snapshot?.overallOk ?? true;
  const tone = ok
    ? {
        card: "border-emerald-500/25 bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08]",
        circle: "bg-emerald-500 text-white shadow-[0_0_0_6px_rgb(16_185_129/0.15)]",
        divider: "border-emerald-500/20",
      }
    : {
        card: "border-red-500/30 bg-red-500/[0.06] dark:bg-red-500/[0.08]",
        circle: "bg-red-500 text-white shadow-[0_0_0_6px_rgb(239_68_68/0.18)]",
        divider: "border-red-500/20",
      };
  const quietButton =
    "inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-sm font-medium text-fg-soft shadow-xs transition-colors hover:bg-subtle hover:text-fg";

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
      <h1 className="text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
        {copy.heading}
      </h1>

      {notifyFlashMessage ? (
        <p
          className={
            notifyFlash === "verified" || notifyFlash === "unsubscribed"
              ? "mt-6 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-100"
              : "mt-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100"
          }
          role="status"
        >
          {notifyFlashMessage}
        </p>
      ) : null}

      {source === "live" ? (
        <p className="mt-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100">
          {copy.devLiveProbeBefore} <strong>{copy.devLiveProbeStrong}</strong>{" "}
          {copy.devLiveProbeAfter}
        </p>
      ) : null}

      {!snapshot && source === "none" ? (
        <p className="mt-6 rounded-lg border border-line bg-surface-muted px-4 py-3 text-sm text-fg-soft">
          {mongoConfigured ? copy.noSnapshotCron : copy.noSnapshotMongo}
        </p>
      ) : null}

      {/* Summary: the one thing most visitors came for. */}
      {snapshot ? (
        <section className={`mt-8 overflow-hidden rounded-2xl border ${tone.card}`} aria-live="polite">
          <div className="flex flex-col gap-6 px-6 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <div className="flex items-center gap-4">
              <span className={`grid size-12 shrink-0 place-items-center rounded-full ${tone.circle}`}>
                <StatusGlyph ok={ok} />
              </span>
              <div>
                <h2 className="text-xl font-semibold tracking-tight text-fg sm:text-2xl">
                  {ok ? copy.allChecksPassing : copy.someChecksFailing}
                </h2>
                {/* The label already ends in "UTC". */}
                <p className="mt-0.5 text-sm text-fg-muted">
                  {copy.updated} {checkedAtLabel}
                </p>
              </div>
            </div>
            {uptime?.variant === "stored" ? (
              <div className="sm:text-right" aria-label={copy.ariaUptimeStored}>
                <p
                  className={`text-3xl font-semibold tabular-nums tracking-tight ${uptimePercentHeadlineClass[uptimePercentTier(uptime.percent)]}`}
                >
                  {formatPercent(uptime.percent)}{" "}
                  <span className="text-base font-medium text-fg-subtle">{copy.uptimeWord}</span>
                </p>
                <p className="mt-0.5 text-xs tabular-nums text-fg-subtle">
                  {interpolate(copy.uptimeRunsShort, {
                    passed: uptime.passedRuns,
                    total: uptime.totalRuns,
                  })}
                </p>
              </div>
            ) : uptime?.variant === "dev" ? (
              <div className="sm:text-right" aria-label={copy.ariaUptimeDev}>
                <p
                  className={`text-3xl font-semibold tabular-nums tracking-tight ${uptimePercentHeadlineClass[uptimePercentTier(uptime.percent)]}`}
                >
                  {uptime.percent}%{" "}
                  <span className="text-base font-medium text-fg-subtle">{copy.onThisPageLoad}</span>
                </p>
                <p className="mt-0.5 max-w-xs text-xs text-fg-subtle">{copy.devUptimeNote}</p>
              </div>
            ) : source === "mongodb" ? (
              <p className="max-w-xs text-xs text-fg-subtle sm:text-right">{copy.uptimePending}</p>
            ) : null}
          </div>
          <div
            className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t px-6 py-3 sm:px-8 ${tone.divider}`}
          >
            <p className="text-xs text-fg-muted">
              {copy.introBeforeLink}{" "}
              <a href="/api/status.json" className="font-mono text-accent hover:text-accent-hover">
                /api/status.json
              </a>
              {copy.introAfterLink}
            </p>
            <div className="flex flex-wrap gap-2">
              <a href="#status-subscribe-heading" className={quietButton}>
                {copy.subscribeSectionHeading}
              </a>
              {uptime?.variant === "stored" ? (
                <button type="button" onClick={() => setEmbedModalOpen(true)} className={quietButton}>
                  {copy.embedBadgeButton}
                </button>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-12">
        <div className="min-w-0">
          {snapshot ? (
            <section aria-labelledby="status-services-heading">
              <h2 id="status-services-heading" className="text-lg font-semibold tracking-tight text-fg">
                {copy.servicesHeading}
              </h2>
              <ul className="mt-4 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface shadow-card">
                {monitorOrder.map((id) => {
                  const r = snapshot.results.find((x) => x.id === id);
                  if (r) {
                    return (
                      <StatusMonitorRow
                        key={id}
                        r={r}
                        points={timelines[id] ?? []}
                        source={source}
                        copy={copy}
                        probeEnvRegionId={probeEnvRegionId}
                        probeRegionLabels={probeRegionLabels}
                      />
                    );
                  }
                  const pending = pendingMonitors.find((m) => m.id === id);
                  return pending ? <StatusPendingMonitorRow key={id} m={pending} copy={copy} /> : null;
                })}
              </ul>
              <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-fg-subtle" aria-hidden="true">
                <li className="flex items-center gap-1.5">
                  <span className="size-2 rounded-[2px] bg-red-600 dark:bg-red-500" />
                  {copy.timelineIssueLabelDown}
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="size-2 rounded-[2px] bg-amber-400" />
                  {copy.timelineIssueLabelNotice}
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="size-2 rounded-[2px] bg-sky-500" />
                  {copy.timelineIssueLabelMaintenance}
                </li>
              </ul>
            </section>
          ) : null}

          <div className="[&>section]:mt-12">
            <StatusManualIncidents incidents={manualIncidents} copy={copy} />
          </div>

          {snapshot ? (
            <div className="[&>section]:mt-12">
              <StatusIncidentLog
                incidentLogHasEntries={incidentLogHasEntries}
                incidentsByTarget={incidentsByTarget}
                monitorOrder={monitorOrder}
                targetNames={targetNames}
                copy={copy}
              />
            </div>
          ) : null}
        </div>

        <aside className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start [&>section]:mt-0">
          <StatusSubscribeSection
            copy={copy}
            feedUrl={feedUrl}
            subscribeEmailAvailable={subscribeEmailAvailable}
          />
          <StatusMaintenanceSection copy={copy} windows={maintenance} />
          <StatusDeploySection copy={copy} deploy={deploy} />
          <StatusTrustSection copy={copy} />
        </aside>
      </div>

      <StatusUptimeBadgeModal
        open={embedModalOpen}
        onClose={() => setEmbedModalOpen(false)}
        copy={copy}
        locale={locale}
      />

      {/* For people who run inta.dev, not for visitors checking status: folded away. */}
      <details className="group mt-14 border-t border-line pt-6" aria-label={copy.footnoteAria}>
        <summary className="flex cursor-pointer list-none items-center gap-2 text-[0.7rem] font-semibold uppercase tracking-wider text-fg-faint hover:text-fg-subtle">
          <span aria-hidden="true" className="transition-transform group-open:rotate-90">›</span>
          {copy.footnoteTitle}
        </summary>
        <div className="mt-3 max-w-3xl text-xs leading-relaxed text-fg-subtle">
          <p>
            {copy.footnoteP1Before}{" "}
            <strong className="font-medium text-fg-muted">{copy.footnoteP1Strong}</strong>{" "}
            {copy.footnoteP1After}
          </p>
          <p className="mt-2">
            {copy.footnoteP2a}{" "}
            <code className="rounded bg-subtle px-1 font-mono text-[0.7rem]">STATUS_CHECK_TARGETS_JSON</code>{" "}
            {copy.footnoteP2b}{" "}
            <code className="rounded bg-subtle px-1 font-mono text-[0.7rem]">STATUS_CHECK_EXTRA_JSON</code>{" "}
            {copy.footnoteP2c} {copy.footnoteP2d}{" "}
            <code className="rounded bg-subtle px-1 font-mono text-[0.7rem]">latencyMs</code>
            {copy.footnoteP2e}
          </p>
        </div>
      </details>
    </div>
  );
}
