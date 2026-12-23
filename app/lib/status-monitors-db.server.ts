/**
 * Monitors created from `/internal/status-ops`. They're merged into `getStatusTargets()`
 * (see `refreshStatusTargets`) and checked by the cron like the built-in ones.
 */
import { isIP } from "node:net";

import { getCollection } from "~/lib/mongodb.server";
import { STATUS_MONITORS_COLLECTION } from "~/lib/mongodb-schema.server";
import {
  getConfiguredStatusTargets,
  refreshStatusTargets,
  type StatusMonitorRow,
  type StatusTargetExpect,
} from "~/lib/status-targets.server";

export const MONITOR_NAME_MAX = 80;
const MONITOR_URL_MAX = 2000;
const ID_RE = /^[a-z0-9][a-z0-9-]{0,62}$/;

type Result = { ok: true } | { ok: false; error: string };

function isPrivateIpv4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number) as [number, number];
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

/**
 * Only public http(s) URLs: the cron fetches them from our servers, so refuse localhost,
 * private networks and cloud metadata addresses. (Hostnames aren't resolved here.)
 */
export function checkMonitorUrl(raw: string): { ok: true; url: string } | { ok: false; error: string } {
  const value = raw.trim();
  if (!value || value.length > MONITOR_URL_MAX) return { ok: false, error: "Enter the URL to check." };
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    return { ok: false, error: "That isn't a valid URL. Include https://." };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { ok: false, error: "Use an http:// or https:// URL." };
  if (u.username || u.password) return { ok: false, error: "Don't put credentials in the URL." };
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const version = isIP(host);
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    (version === 4 && isPrivateIpv4(host)) ||
    (version === 6 && (host === "::1" || host === "::" || /^f[cd]|^fe[89ab]/.test(host) || host.startsWith("::ffff:")))
  ) {
    return { ok: false, error: "Monitors must check a public address, not localhost or a private network." };
  }
  if (!version && !host.includes(".")) return { ok: false, error: "Use a full public hostname (e.g. www.example.com)." };
  return { ok: true, url: u.toString() };
}

export type MonitorInput = { name: string; url: string; method: string; expectStatus?: string; expectBody?: string };

/**
 * "What counts as up" from the form: `expectStatus` like "200, 401" (empty: any 2xx) and
 * `expectBody`, text the response must contain (empty: not checked).
 */
export function parseMonitorExpect(input: { expectStatus?: string; expectBody?: string; method: string }):
  | { ok: true; expect: StatusTargetExpect | undefined }
  | { ok: false; error: string } {
  const parts = (input.expectStatus ?? "").split(/[\s,]+/).filter(Boolean);
  const status: number[] = [];
  for (const p of parts) {
    const n = Number(p);
    if (!Number.isInteger(n) || n < 100 || n > 599) return { ok: false, error: `“${p}” isn't an HTTP status code (100–599).` };
    if (!status.includes(n)) status.push(n);
  }
  if (status.length > 10) return { ok: false, error: "List at most 10 status codes." };
  const bodyIncludes = (input.expectBody ?? "").trim();
  if (bodyIncludes.length > 200) return { ok: false, error: "The expected text can be at most 200 characters." };
  if (bodyIncludes && input.method === "HEAD") return { ok: false, error: "HEAD responses have no body. Use GET to check for text." };
  if (!status.length && !bodyIncludes) return { ok: true, expect: undefined };
  return { ok: true, expect: { ...(status.length ? { status } : {}), ...(bodyIncludes ? { bodyIncludes } : {}) } };
}

function validate(input: MonitorInput):
  | { ok: true; name: string; url: string; method: "GET" | "HEAD"; expect: StatusTargetExpect | undefined }
  | { ok: false; error: string } {
  const name = input.name.trim();
  if (!name || name.length > MONITOR_NAME_MAX) return { ok: false, error: `Name is required (max ${MONITOR_NAME_MAX} characters).` };
  if (input.method !== "GET" && input.method !== "HEAD") return { ok: false, error: "Choose GET or HEAD." };
  const url = checkMonitorUrl(input.url);
  if (!url.ok) return url;
  const expect = parseMonitorExpect(input);
  if (!expect.ok) return expect;
  return { ok: true, name, url: url.url, method: input.method, expect: expect.expect };
}

export async function createCustomMonitor(input: MonitorInput & { id: string; createdByEmail: string }): Promise<Result> {
  const id = input.id.trim().toLowerCase();
  if (!ID_RE.test(id)) return { ok: false, error: "ID: lowercase letters, digits and hyphens, starting with a letter or digit (max 63)." };
  if (getConfiguredStatusTargets().some((t) => t.id === id)) return { ok: false, error: "A built-in monitor already uses this ID." };
  const v = validate(input);
  if (!v.ok) return v;
  const col = await getCollection<StatusMonitorRow>(STATUS_MONITORS_COLLECTION);
  if (!col) return { ok: false, error: "MongoDB is not configured." };
  const now = new Date();
  try {
    await col.insertOne({
      id,
      name: v.name,
      url: v.url,
      method: v.method,
      ...(v.expect ? { expect: v.expect } : {}),
      paused: false,
      createdAt: now,
      updatedAt: now,
      createdByEmail: input.createdByEmail.trim().toLowerCase(),
    });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) return { ok: false, error: "A monitor with this ID already exists." };
    return { ok: false, error: "Could not save the monitor." };
  }
  await refreshStatusTargets(true);
  return { ok: true };
}

export async function updateCustomMonitor(input: MonitorInput & { id: string }): Promise<Result> {
  const v = validate(input);
  if (!v.ok) return v;
  const col = await getCollection<StatusMonitorRow>(STATUS_MONITORS_COLLECTION);
  if (!col) return { ok: false, error: "MongoDB is not configured." };
  const r = await col.updateOne(
    { id: input.id },
    {
      $set: { name: v.name, url: v.url, method: v.method, updatedAt: new Date(), ...(v.expect ? { expect: v.expect } : {}) },
      ...(v.expect ? {} : { $unset: { expect: "" } }),
    },
  );
  if (r.matchedCount === 0) return { ok: false, error: "Monitor not found." };
  await refreshStatusTargets(true);
  return { ok: true };
}

export async function setCustomMonitorPaused(id: string, paused: boolean): Promise<boolean> {
  const col = await getCollection<StatusMonitorRow>(STATUS_MONITORS_COLLECTION);
  if (!col) return false;
  const r = await col.updateOne({ id }, { $set: { paused, updatedAt: new Date() } });
  await refreshStatusTargets(true);
  return r.matchedCount === 1;
}

/** Removes the monitor. Its stored history expires on its own. */
export async function deleteCustomMonitor(id: string): Promise<boolean> {
  const col = await getCollection<StatusMonitorRow>(STATUS_MONITORS_COLLECTION);
  if (!col) return false;
  const r = await col.deleteOne({ id });
  await refreshStatusTargets(true);
  return r.deletedCount === 1;
}

export async function getCustomMonitor(id: string): Promise<StatusMonitorRow | null> {
  const col = await getCollection<StatusMonitorRow>(STATUS_MONITORS_COLLECTION);
  if (!col) return null;
  return col.findOne({ id }, { projection: { _id: 0 } });
}
