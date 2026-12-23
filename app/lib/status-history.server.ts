import {
  formatDateTimeMediumUtc,
  formatDateTimeShortUtc,
} from "./format-datetime";
import type { StatusProbeResult } from "./status-probe.server";
import { getCollection } from "./mongodb.server";
import { STATUS_HISTORY_COLLECTION } from "./mongodb-schema.server";
import { listManualIncidentRowsOverlappingRange } from "./status-manual-incidents.server";
import { listMaintenanceWindowsOverlappingRange } from "./status-maintenance-db.server";
import {
  filterMaintenanceWindowsOverlappingRange,
  getConfiguredMaintenanceWindows,
  mergeMaintenanceById,
  type StatusMaintenanceWindow,
} from "./status-maintenance.server";
import { canonicalProbeRegionForHistory } from "./status-probe-regions.server";
import {
  hourlyTargetStats,
  loadHourlyDocs,
  recordHourlyRun,
  type StatusHourlyDoc,
} from "./status-history-hourly.server";

export type StatusHistoryRow = {
  checkedAt: Date;
  /** Which worker wrote this row (multi-region crons). Omitted / null = legacy single-region. */
  probeRegion?: string | null;
  overallOk: boolean;
  results: Array<{
    id: string;
    ok: boolean;
    latencyMs?: number;
    /** From `StatusProbeResult.error` when the check failed. */
    error?: string | null;
    statusCode?: number | null;
  }>;
};

/** Per-sample bar colour on monitor timelines (probe vs operator notice vs maintenance). */
export type StatusTimelineSegmentKind =
  | "up"
  | "probe_down"
  | "operator_notice"
  | "maintenance";

/**
 * One bar of a monitor timeline: a slice of the window (oldest bar first), from hourly summaries.
 * `runs` is 0 when nothing was stored for that slice.
 */
export type StatusTimelinePoint = {
  ok: boolean;
  /** Worst state in the slice. */
  segmentKind: StatusTimelineSegmentKind;
  checkedAt: string;
  /** Precomputed on the server so SSR HTML matches hydration (no client `Intl`). */
  checkedAtLabel: string;
  toLabel: string;
  /** Checks in the slice, and those not fully clear (failed, or under a notice / maintenance). */
  runs: number;
  flagged: number;
  /** Average latency of the slice's checks. */
  latencyMs?: number;
};

export type StatusIncidentFailure = {
  id: string;
  /** Developer-facing reason from the probe (or a fallback for older stored rows). */
  summary: string;
};

export type StatusIncident = {
  checkedAt: string;
  checkedAtLabel: string;
  failures: StatusIncidentFailure[];
};

/** Rolling window for timelines, uptime, and incident log (UTC clock on `checkedAt`). */
function historyWindowHours(): number {
  const n = Number(process.env.STATUS_HISTORY_WINDOW_HOURS);
  if (Number.isFinite(n) && n >= 1 && n <= 24 * 365) return Math.floor(n);
  return 24 * 90;
}

/** Safety cap on how many history rows we load per request (cron may run more often than once per minute). */
function historyMaxRowsCap(): number {
  const n = Number(process.env.STATUS_HISTORY_MAX_ROWS);
  if (Number.isFinite(n) && n >= 50 && n <= 20000) return Math.floor(n);
  return 5000;
}

export function getStatusHistoryWindowHours(): number {
  return historyWindowHours();
}

export function getStatusHistoryMaxRowsCap(): number {
  return historyMaxRowsCap();
}

/**
 * Max rows loaded for history queries (safety cap). Kept for JSON/badge field names that
 * historically used “points”.
 */
export function getStatusHistoryMaxPoints(): number {
  return historyMaxRowsCap();
}

/**
 * Failed raw runs in the window, newest first, for the incident log. Raw runs expire after 14
 * days; the region filter is part of the query so other regions' rows don't use up the cap.
 */
async function loadFailedRunsNewestFirst(): Promise<StatusHistoryRow[]> {
  const col = await getCollection<StatusHistoryRow>(STATUS_HISTORY_COLLECTION);
  if (!col) return [];
  const since = new Date(Date.now() - historyWindowHours() * MS_PER_HOUR);
  const canonical = canonicalProbeRegionForHistory();
  return col
    .find({
      checkedAt: { $gte: since },
      "results.ok": false,
      ...(canonical ? { probeRegion: { $in: [canonical, null] } } : {}),
    })
    .sort({ checkedAt: -1 })
    .limit(historyMaxRowsCap())
    .toArray();
}

export type StoredOverallUptime = {
  /** 0–100, one decimal. */
  percent: number;
  passedRuns: number;
  totalRuns: number;
  /**
   * Use in “last N days/hours” copy: min(configured rolling window, span actually stored).
   * Never larger than the configured window.
   */
  displayWindowHours: number;
};

const MS_PER_HOUR = 60 * 60 * 1000;

/**
 * Hours to show in human-facing uptime copy (badge, widget, intro line). Capped by the
 * configured history window, and derived from actual stored samples when that span is shorter.
 */
export function getEffectiveHistoryWindowHoursForDisplay(
  configuredWindowHours: number,
  oldestCheckedAt: Date,
  newestCheckedAt: Date,
): number {
  const spanMs = Math.max(0, newestCheckedAt.getTime() - oldestCheckedAt.getTime());
  const spanHours = Math.max(1, Math.ceil(spanMs / MS_PER_HOUR));
  return Math.min(configuredWindowHours, spanHours);
}

type ManualIncidentRange = {
  createdAt: Date;
  resolvedAt: Date | null;
  affectedTargetIds?: string[];
};

function instantInMaintenanceWindow(
  w: StatusMaintenanceWindow,
  t: Date,
): boolean {
  const startMs = Date.parse(w.startsAt);
  const endMs = Date.parse(w.endsAt);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false;
  const x = t.getTime();
  return x >= startMs && x < endMs;
}

function manualIncidentActiveAt(incident: ManualIncidentRange, t: Date): boolean {
  if (t.getTime() < incident.createdAt.getTime()) return false;
  if (incident.resolvedAt != null && t.getTime() >= incident.resolvedAt.getTime()) {
    return false;
  }
  return true;
}

/** Whether a window applies to a target (`null`: to a run of all `runTargets`). */
function appliesTo(affected: string[] | undefined, targetId: string | null, runTargets: string[]): boolean {
  if (!affected?.length) return true;
  return targetId != null ? affected.includes(targetId) : affected.some((id) => runTargets.includes(id));
}

/** Instants sampled per hour to estimate how much of it a notice or maintenance window covered. */
const SAMPLES_PER_HOUR = 12;

/**
 * Share of an hour (up to `now`) under an operator notice or maintenance window that applies,
 * and which of the two was worse. Hourly summaries have no per-run times, so a window covering a
 * quarter of the hour flags a quarter of that hour's passing checks.
 */
function hourCoverage(
  hourStart: Date,
  now: Date,
  targetId: string | null,
  runTargets: string[],
  maintenance: StatusMaintenanceWindow[],
  manualIncidents: ManualIncidentRange[],
): { fraction: number; kind: StatusTimelineSegmentKind } {
  const end = Math.min(hourStart.getTime() + MS_PER_HOUR, now.getTime());
  const span = end - hourStart.getTime();
  if (span <= 0) return { fraction: 0, kind: "up" };
  let hits = 0;
  let kind: StatusTimelineSegmentKind = "up";
  for (let i = 0; i < SAMPLES_PER_HOUR; i++) {
    const t = new Date(hourStart.getTime() + ((i + 0.5) / SAMPLES_PER_HOUR) * span);
    if (manualIncidents.some((m) => manualIncidentActiveAt(m, t) && appliesTo(m.affectedTargetIds, targetId, runTargets))) {
      hits++;
      kind = "operator_notice";
    } else if (maintenance.some((w) => instantInMaintenanceWindow(w, t) && appliesTo(w.affectedTargetIds, targetId, runTargets))) {
      hits++;
      if (kind === "up") kind = "maintenance";
    }
  }
  return { fraction: hits / SAMPLES_PER_HOUR, kind };
}

/** Notices and maintenance windows overlapping the stored range (env + Mongo). */
async function windowsOverlapping(rangeStart: Date, rangeEnd: Date) {
  const envOverlapping = filterMaintenanceWindowsOverlappingRange(
    getConfiguredMaintenanceWindows(),
    rangeStart,
    rangeEnd,
  );
  const [mongoMaintOverlapping, manualIncidents] = await Promise.all([
    listMaintenanceWindowsOverlappingRange(rangeStart, rangeEnd),
    listManualIncidentRowsOverlappingRange(rangeStart, rangeEnd),
  ]);
  return {
    maintenance: mergeMaintenanceById(envOverlapping, mongoMaintOverlapping),
    manualIncidents: manualIncidents as ManualIncidentRange[],
  };
}

function storedTargetIds(doc: StatusHourlyDoc): string[] {
  return Object.keys(doc.targets ?? {});
}

/**
 * Share of cron runs in the window that count as “up”: every target passed, outside operator
 * notices and maintenance windows that apply (global, or to a monitored target).
 */
export async function getStoredOverallUptime(): Promise<StoredOverallUptime | null> {
  const now = new Date();
  const docs = (await loadHourlyDocs(historyWindowHours(), now)).filter((d) => d.runs > 0);
  if (docs.length === 0) return null;

  const rangeStart = docs[0]!.hour;
  const { maintenance, manualIncidents } = await windowsOverlapping(rangeStart, now);

  let totalRuns = 0;
  let passedRuns = 0;
  for (const d of docs) {
    const { fraction } = hourCoverage(d.hour, now, null, storedTargetIds(d), maintenance, manualIncidents);
    totalRuns += d.runs;
    passedRuns += d.runsOk - Math.round(d.runsOk * fraction);
  }
  const percent = Math.round((passedRuns / totalRuns) * 1000) / 10;
  const displayWindowHours = getEffectiveHistoryWindowHoursForDisplay(historyWindowHours(), rangeStart, now);
  return { percent, passedRuns, totalRuns, displayWindowHours };
}

/**
 * Record one cron run: the raw row (incident log, 14-day TTL) and its hour's summary (timelines
 * and uptime over the full window).
 */
export type AppendStatusHistoryOptions = {
  probeRegion?: string | null;
};

export async function appendStatusHistoryRun(
  results: StatusProbeResult[],
  overallOk: boolean,
  options?: AppendStatusHistoryOptions,
): Promise<boolean> {
  const col = await getCollection<StatusHistoryRow>(STATUS_HISTORY_COLLECTION);
  if (!col) return false;
  const probeRegion = options?.probeRegion?.trim() || null;
  const doc: StatusHistoryRow = {
    checkedAt: new Date(),
    overallOk,
    results: results.map((r) => ({
      id: r.id,
      ok: r.ok,
      latencyMs: r.latencyMs,
      error: r.error,
      statusCode: r.statusCode,
    })),
  };
  if (probeRegion) doc.probeRegion = probeRegion;
  // Summary first: its one-time backfill reads raw rows, and must not count this run twice.
  await recordHourlyRun(doc, probeRegion);
  await col.insertOne(doc);
  return true;
}

/** Most bars per timeline; fewer when less than this many hours are stored. */
const TIMELINE_BARS = 60;

export type StatusTimelines = {
  /** Bars per monitor id, oldest first. */
  bars: Record<string, StatusTimelinePoint[]>;
  /** Hours the bars actually span (≤ configured window); 0 when nothing is stored. */
  spanHours: number;
};

/**
 * Per-monitor timelines over the stored part of the window, from hourly summaries: up to 60
 * equal slices, each coloured by its worst state, with check counts and average latency.
 */
export async function getStatusTimelines(targetIds: string[]): Promise<StatusTimelines> {
  const bars: Record<string, StatusTimelinePoint[]> = Object.fromEntries(targetIds.map((id) => [id, []]));
  if (targetIds.length === 0) return { bars, spanHours: 0 };

  const now = new Date();
  const docs = (await loadHourlyDocs(historyWindowHours(), now)).filter((d) => d.runs > 0);
  if (docs.length === 0) return { bars, spanHours: 0 };

  const rangeStart = docs[0]!.hour;
  const spanHours = Math.max(1, Math.ceil((now.getTime() - rangeStart.getTime()) / MS_PER_HOUR));
  const n = Math.min(TIMELINE_BARS, spanHours);
  const sliceMs = (now.getTime() - rangeStart.getTime()) / n;
  const { maintenance, manualIncidents } = await windowsOverlapping(rangeStart, now);

  const SEVERITY: Record<StatusTimelineSegmentKind, number> = { up: 0, maintenance: 1, operator_notice: 2, probe_down: 3 };
  for (const id of targetIds) {
    const acc = Array.from({ length: n }, () => ({
      runs: 0,
      flagged: 0,
      latencySum: 0,
      latencyCount: 0,
      worst: "up" as StatusTimelineSegmentKind,
    }));
    for (const d of docs) {
      const t = hourlyTargetStats(d, id);
      // An hour without this target (added later, or checked by another runner) says nothing about it.
      if (!t || t.runs === 0) continue;
      const i = Math.min(n - 1, Math.max(0, Math.floor((d.hour.getTime() - rangeStart.getTime()) / sliceMs)));
      const b = acc[i]!;
      const failed = t.runs - t.ok;
      const cover = hourCoverage(d.hour, now, id, [], maintenance, manualIncidents);
      const kind: StatusTimelineSegmentKind = failed > 0 ? "probe_down" : cover.kind;
      b.runs += t.runs;
      b.flagged += failed + Math.round(t.ok * cover.fraction);
      b.latencySum += t.latencySum ?? 0;
      b.latencyCount += t.latencyCount ?? 0;
      if (SEVERITY[kind] > SEVERITY[b.worst]) b.worst = kind;
    }
    bars[id] = acc.map((b, i) => {
      const from = new Date(rangeStart.getTime() + i * sliceMs).toISOString();
      const to = new Date(rangeStart.getTime() + (i + 1) * sliceMs).toISOString();
      return {
        ok: b.worst !== "probe_down",
        segmentKind: b.worst,
        checkedAt: from,
        checkedAtLabel: formatDateTimeShortUtc(from),
        toLabel: formatDateTimeShortUtc(to),
        runs: b.runs,
        flagged: b.flagged,
        ...(b.latencyCount > 0 ? { latencyMs: Math.round(b.latencySum / b.latencyCount) } : {}),
      };
    });
  }
  return { bars, spanHours };
}

function incidentFailureSummary(r: {
  error?: string | null;
  statusCode?: number | null;
}): string {
  const msg = r.error?.trim();
  if (msg) return msg;
  if (r.statusCode != null) {
    return `HTTP ${r.statusCode} — a check passes only on a 2xx response.`;
  }
  return "No successful HTTP response (timeout, DNS, TLS, or network error).";
}

/**
 * Recent failed runs per monitor (newest first within each list), from raw runs (last 14 days).
 * Each entry is a single target so consecutive grouping matches that monitor only.
 */
export async function getRecentStatusIncidentsByTarget(
  targetIds: string[],
  limitPerTarget = 25,
): Promise<Record<string, StatusIncident[]>> {
  const rowsNewestFirst = await loadFailedRunsNewestFirst();
  const want = new Set(targetIds);
  const per: Record<string, StatusIncident[]> = Object.fromEntries(
    targetIds.map((id) => [id, [] as StatusIncident[]]),
  );

  for (const row of rowsNewestFirst) {
    const failed = row.results.filter((r) => !r.ok);
    for (const f of failed) {
      if (!want.has(f.id)) continue;
      const list = per[f.id];
      if (list.length >= limitPerTarget) continue;
      const iso = row.checkedAt.toISOString();
      list.push({
        checkedAt: iso,
        checkedAtLabel: formatDateTimeMediumUtc(iso),
        failures: [
          {
            id: f.id,
            summary: incidentFailureSummary(f),
          },
        ],
      });
    }
  }
  return per;
}
