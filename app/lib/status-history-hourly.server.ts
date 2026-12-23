import type { Collection } from "mongodb";

import { getCollection } from "./mongodb.server";
import { STATUS_HISTORY_COLLECTION, STATUS_HOURLY_COLLECTION } from "./mongodb-schema.server";
import { canonicalProbeRegionForHistory } from "./status-probe-regions.server";

/**
 * Hourly per-monitor summaries of the status cron. Raw runs (`platform_status_history`) expire
 * after 14 days and arrive every minute from each region, so loading them for a 90-day view hit
 * the row cap after about two days. One small document per UTC hour and probe region covers the
 * whole window: timelines, latency trends and headline uptime read these instead.
 */
export type StatusHourlyTargetStats = {
  /** Checks of this target in the hour. */
  runs: number;
  /** Checks that passed. */
  ok: number;
  latencySum: number;
  latencyCount: number;
  lastError?: string | null;
  lastStatusCode?: number | null;
};

export type StatusHourlyDoc = {
  /** Start of the UTC hour. */
  hour: Date;
  /** Probe region of the cron worker; null for workers without one. */
  region: string | null;
  /** Cron runs in the hour, and those where every target passed (headline uptime). */
  runs: number;
  runsOk: number;
  targets: Record<string, StatusHourlyTargetStats>;
};

type RunInput = {
  checkedAt: Date;
  overallOk: boolean;
  results: Array<{ id: string; ok: boolean; latencyMs?: number; error?: string | null; statusCode?: number | null }>;
};

const HOUR_MS = 60 * 60 * 1000;

/** Marks the one-time backfill from raw runs. Its far-future `hour` keeps it out of every read. */
const BACKFILL_MARKER = { hour: new Date("9999-01-01T00:00:00Z"), region: "__backfill_v1__" };

export function startOfUtcHour(d: Date): Date {
  return new Date(Math.floor(d.getTime() / HOUR_MS) * HOUR_MS);
}

/** Mongo field names cannot contain dots or start with `$`. */
function targetKey(id: string): string {
  return id.replace(/\./g, "_").replace(/^\$/, "_");
}

function incrementsFor(run: RunInput): { inc: Record<string, number>; set: Record<string, unknown> } {
  const inc: Record<string, number> = { runs: 1, runsOk: run.overallOk ? 1 : 0 };
  const set: Record<string, unknown> = {};
  for (const r of run.results) {
    const k = `targets.${targetKey(r.id)}`;
    inc[`${k}.runs`] = 1;
    inc[`${k}.ok`] = r.ok ? 1 : 0;
    if (typeof r.latencyMs === "number" && Number.isFinite(r.latencyMs)) {
      inc[`${k}.latencySum`] = Math.round(r.latencyMs);
      inc[`${k}.latencyCount`] = 1;
    }
    if (!r.ok) {
      set[`${k}.lastError`] = r.error ?? null;
      set[`${k}.lastStatusCode`] = r.statusCode ?? null;
    }
  }
  return { inc, set };
}

async function hourlyCollection(): Promise<Collection<StatusHourlyDoc> | null> {
  return getCollection<StatusHourlyDoc>(STATUS_HOURLY_COLLECTION);
}

async function upsertRun(col: Collection<StatusHourlyDoc>, run: RunInput, region: string | null): Promise<void> {
  const { inc, set } = incrementsFor(run);
  const filter = { hour: startOfUtcHour(run.checkedAt), region };
  const update = { $inc: inc, ...(Object.keys(set).length ? { $set: set } : {}) };
  try {
    await col.updateOne(filter, update, { upsert: true });
  } catch (e) {
    // Two regions creating the same hour's document at once: one upsert loses the unique index race.
    if ((e as { code?: number }).code !== 11000) throw e;
    await col.updateOne(filter, update, { upsert: true });
  }
}

/**
 * Summarise the raw runs that exist from before hourly summaries did (up to 14 days), once.
 * The marker insert is the lock, so concurrent regional crons don't both backfill.
 */
async function backfillFromRawOnce(col: Collection<StatusHourlyDoc>): Promise<void> {
  try {
    await col.insertOne({ ...BACKFILL_MARKER, runs: 0, runsOk: 0, targets: {} });
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return; // Already done, or in progress elsewhere.
    throw e;
  }
  const raw = await getCollection<RunInput & { probeRegion?: string | null }>(STATUS_HISTORY_COLLECTION);
  if (!raw) return;
  const buckets = new Map<string, { hour: Date; region: string | null; inc: Record<string, number>; set: Record<string, unknown> }>();
  const cursor = raw.find({}, { projection: { _id: 0, checkedAt: 1, overallOk: 1, results: 1, probeRegion: 1 } });
  for await (const row of cursor) {
    if (!(row.checkedAt instanceof Date)) continue;
    const hour = startOfUtcHour(row.checkedAt);
    const region = row.probeRegion ?? null;
    const key = `${hour.getTime()}|${region ?? ""}`;
    const b = buckets.get(key) ?? { hour, region, inc: {}, set: {} };
    const { inc, set } = incrementsFor({ checkedAt: row.checkedAt, overallOk: row.overallOk, results: row.results ?? [] });
    for (const [k, v] of Object.entries(inc)) b.inc[k] = (b.inc[k] ?? 0) + v;
    Object.assign(b.set, set); // Rows come oldest first: the newest failure's message wins.
    buckets.set(key, b);
  }
  const ops = [...buckets.values()].map((b) => ({
    updateOne: {
      filter: { hour: b.hour, region: b.region },
      update: { $inc: b.inc, ...(Object.keys(b.set).length ? { $set: b.set } : {}) },
      upsert: true,
    },
  }));
  for (let i = 0; i < ops.length; i += 500) {
    await col.bulkWrite(ops.slice(i, i + 500), { ordered: false });
  }
}

/** Add one cron run to its hour's summary (backfilling from raw runs the first time). */
export async function recordHourlyRun(run: RunInput, region: string | null): Promise<void> {
  const col = await hourlyCollection();
  if (!col) return;
  await backfillFromRawOnce(col);
  await upsertRun(col, run, region);
}

/**
 * Hourly summaries in the window, oldest first, restricted like raw history to the canonical
 * probe region (plus workers without one) when `STATUS_CANONICAL_PROBE_REGION` is set.
 */
export async function loadHourlyDocs(windowHours: number, now = new Date()): Promise<StatusHourlyDoc[]> {
  const col = await hourlyCollection();
  if (!col) return [];
  const since = startOfUtcHour(new Date(now.getTime() - windowHours * HOUR_MS));
  const canonical = canonicalProbeRegionForHistory();
  return col
    .find(
      { hour: { $gte: since, $lte: now }, ...(canonical ? { region: { $in: [canonical, null] } } : {}) },
      { projection: { _id: 0 } },
    )
    .sort({ hour: 1 })
    .toArray();
}

export function hourlyTargetStats(doc: StatusHourlyDoc, id: string): StatusHourlyTargetStats | undefined {
  return doc.targets?.[targetKey(id)];
}
