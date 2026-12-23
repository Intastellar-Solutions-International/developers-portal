/**
 * Wall-clock time in a named zone ↔ UTC, with `Intl` only (browser and server). Used by the ops
 * page so operators pick Danish time and the stored value is UTC.
 */

export const OPS_TIME_ZONE = "Europe/Copenhagen";

/** Offset of `zone` from UTC at instant `utcMs`, in minutes (e.g. +60 in winter, +120 in summer). */
function zoneOffsetMinutes(utcMs: number, zone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second"));
  return Math.round((asUtc - Math.floor(utcMs / 1000) * 1000) / 60000);
}

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * `2026-05-01T02:00` (as from `<input type="datetime-local">`) read as wall-clock time in `zone`
 * → UTC ISO string, or null if malformed. In the autumn DST overlap the earlier instant wins;
 * a time skipped in spring resolves to the instant an hour later, like most calendars.
 */
export function zonedLocalToUtcIso(local: string, zone: string = OPS_TIME_ZONE): string | null {
  const m = LOCAL_RE.exec(local.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m;
  const naive = Date.UTC(+y!, +mo! - 1, +d!, +h!, +mi!, s ? +s : 0);
  // Date.UTC rolls 2026-13-99 over into a valid date; reject anything that doesn't round-trip.
  if (Number.isNaN(naive) || new Date(naive).toISOString().slice(0, 16) !== `${y}-${mo}-${d}T${h}:${mi}`) return null;
  // The zone's offsets either side of this wall time (they differ only around a DST change).
  const before = zoneOffsetMinutes(naive - 12 * 3600_000, zone);
  const after = zoneOffsetMinutes(naive + 12 * 3600_000, zone);
  const valid = [...new Set([before, after])]
    .map((o) => naive - o * 60000)
    .filter((utc) => naive - zoneOffsetMinutes(utc, zone) * 60000 === utc);
  // Overlap: two valid instants, take the earlier. Gap: none valid, so use the pre-change offset,
  // which lands an hour later on the clock.
  const utc = valid.length ? Math.min(...valid) : naive - before * 60000;
  return new Date(utc).toISOString();
}

/** UTC ISO → `YYYY-MM-DDTHH:mm` wall-clock in `zone`, for a `datetime-local` value. */
export function utcIsoToZonedLocal(iso: string, zone: string = OPS_TIME_ZONE): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  const local = new Date(ms + zoneOffsetMinutes(ms, zone) * 60000);
  return local.toISOString().slice(0, 16);
}

/** "Fri 1 May 2026, 02:00 UTC" style label for the UTC readout beside a picker. */
export function formatUtcShort(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  return `${new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(ms))} UTC`;
}
