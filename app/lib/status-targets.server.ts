import { getCollection } from "~/lib/mongodb.server";
import { STATUS_MONITORS_COLLECTION } from "~/lib/mongodb-schema.server";

export type StatusTarget = {
  id: string;
  name: string;
  url: string;
  /** Default GET. HEAD avoids downloading large static assets. */
  method?: "GET" | "HEAD" | "POST";
  /** POST only: request body, sent as `application/x-www-form-urlencoded`. */
  body?: string;
  /** What counts as up. Default: any 2xx. */
  expect?: StatusTargetExpect;
};

export type StatusTargetExpect = {
  /** Accepted HTTP status codes (instead of any 2xx). */
  status?: number[];
  /** Text the response body must contain (ignored for HEAD). */
  bodyIncludes?: string;
};

function parseExpect(v: unknown): StatusTargetExpect | undefined {
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  const status = Array.isArray(o.status) ? o.status.filter((n): n is number => Number.isInteger(n) && n >= 100 && n <= 599) : [];
  const bodyIncludes = typeof o.bodyIncludes === "string" && o.bodyIncludes ? o.bodyIncludes : undefined;
  if (!status.length && !bodyIncludes) return undefined;
  return { ...(status.length ? { status } : {}), ...(bodyIncludes ? { bodyIncludes } : {}) };
}

function parseTargetsJson(raw: string | undefined): StatusTarget[] | null {
  if (!raw?.trim()) return null;
  try {
    const v = JSON.parse(raw) as unknown;
    if (!Array.isArray(v)) return null;
    const out: StatusTarget[] = [];
    for (const row of v) {
      if (!row || typeof row !== "object") continue;
      const o = row as Record<string, unknown>;
      const id = typeof o.id === "string" ? o.id : "";
      const name = typeof o.name === "string" ? o.name : "";
      const url = typeof o.url === "string" ? o.url : "";
      const method = o.method === "HEAD" || o.method === "GET" || o.method === "POST" ? o.method : undefined;
      if (!id || !name || !url) continue;
      try {
        new URL(url);
      } catch {
        continue;
      }
      const expect = parseExpect(o.expect);
      out.push({
        id,
        name,
        url,
        ...(method ? { method } : {}),
        ...(method === "POST" && typeof o.body === "string" ? { body: o.body } : {}),
        ...(expect ? { expect } : {}),
      });
    }
    return out.length ? out : null;
  } catch {
    return null;
  }
}

const SHIELD_API = "https://analytics.consentsmanagement.com";

/**
 * The widget's first call in a visitor's browser. With `SHIELD_STATUS_SITEKEY` (a real,
 * public site key, e.g. one made for monitoring) the check gets an actual challenge;
 * without one it checks that an unknown key is refused properly.
 */
function shieldChallengeTarget(): StatusTarget {
  const siteKey = process.env.SHIELD_STATUS_SITEKEY?.trim();
  return {
    id: "shield-challenge",
    name: "Spam protection — challenge API",
    url: `${SHIELD_API}/api/shield-challenge?sitekey=${encodeURIComponent(siteKey || "shk_inta_status_probe")}`,
    expect: siteKey ? { status: [200], bodyIncludes: '"payload"' } : { status: [400], bodyIncludes: "invalid-sitekey" },
  };
}

/** Default checks — override entirely with `STATUS_CHECK_TARGETS_JSON` or extend with `STATUS_CHECK_EXTRA_JSON`. */
const DEFAULT_TARGETS: StatusTarget[] = [
  {
    id: "consents-login",
    name: "Intastellar Consents",
    url: "https://www.intastellarconsents.com",
  },
  {
    id: "consents-uc",
    name: "Consents CDN (uc.js)",
    url: "https://cdn.intastellar.eu/uc.js",
    method: "HEAD",
  },
  {
    id: "inta-dev",
    name: "inta.dev - Developer Portal",
    url: "https://inta.dev/",
    method: "HEAD",
  },
  {
    // Same id as before the move off the old analytics.intastellarsolutions.com host, so its
    // history continues.
    id: "analytics-collect-health",
    name: "Intastellar Consents — analytics collect (health)",
    url: "https://analytics.consentsmanagement.com/collect?health=1",
  },
  {
    id: "shield-widget",
    name: "Spam protection — widget script",
    url: "https://analytics.consentsmanagement.com/api/shield-widget",
    method: "HEAD",
  },
  {
    // The API customers' servers call to check a token. A made-up secret must be refused
    // with its own error: that only happens when the verify service is up and looks it up.
    id: "shield-siteverify",
    name: "Spam protection — verification API",
    url: `${SHIELD_API}/api/shield-siteverify`,
    method: "POST",
    body: "secret=sk_inta_status_probe&response=inta-status-probe",
    expect: { status: [401], bodyIncludes: "invalid-input-secret" },
  },
  {
    id: "help-center",
    name: "Help Center",
    url: "https://help.intastellar.eu/",
    method: "HEAD",
  },
  {
    // The page third-party sites send users to for "Sign in with Intastellar".
    id: "accounts-signin",
    name: "Intastellar Accounts — sign-in",
    url: "https://www.intastellaraccounts.com/signin/v2/ws/oauth/oauthchooser",
  },
];

/**
 * Targets for this run. Set `STATUS_CHECK_TARGETS_JSON` to a JSON array of
 * `{ "id", "name", "url", "method"? }` to replace defaults. Optionally append
 * more with `STATUS_CHECK_EXTRA_JSON` (same shape) when not overriding.
 */
export function getStatusTargets(): StatusTarget[] {
  const base = getConfiguredStatusTargets();
  const taken = new Set(base.map((t) => t.id));
  const custom = (customMonitorCache?.rows ?? [])
    .filter((m) => !m.paused && !taken.has(m.id))
    .map((m) => ({
      id: m.id,
      name: m.name,
      url: m.url,
      ...(m.method === "HEAD" ? { method: "HEAD" as const } : {}),
      ...(m.expect ? { expect: m.expect } : {}),
    }));
  return [...base, ...custom];
}

/** Monitors from code and env only (not the database). */
export function getConfiguredStatusTargets(): (StatusTarget & { source: "builtin" | "env" })[] {
  const fullOverride = parseTargetsJson(process.env.STATUS_CHECK_TARGETS_JSON);
  if (fullOverride?.length) return fullOverride.map((t) => ({ ...t, source: "env" as const }));
  const extra = parseTargetsJson(process.env.STATUS_CHECK_EXTRA_JSON) ?? [];
  const builtin = [...DEFAULT_TARGETS];
  // Right after the widget script, so the three Shield checks sit together.
  builtin.splice(builtin.findIndex((t) => t.id === "shield-widget") + 1, 0, shieldChallengeTarget());
  return [...builtin.map((t) => ({ ...t, source: "builtin" as const })), ...extra.map((t) => ({ ...t, source: "env" as const }))];
}

/* ───────── Monitors added from the ops pages (MongoDB) ───────── */

export type StatusMonitorRow = {
  id: string;
  name: string;
  url: string;
  method: "GET" | "HEAD";
  expect?: StatusTargetExpect;
  /** Paused: not checked and not shown on /status. History is kept. */
  paused: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdByEmail: string;
};

const CUSTOM_MONITOR_TTL_MS = 30_000;
let customMonitorCache: { at: number; rows: StatusMonitorRow[] } | null = null;
let customMonitorLoading: Promise<void> | null = null;

/**
 * Load monitors saved in MongoDB into the cache `getStatusTargets()` reads. Call it at the
 * start of every request that uses monitors; it reuses a fresh cache (30 s) and never throws.
 */
export async function refreshStatusTargets(force = false): Promise<void> {
  if (!force && customMonitorCache && Date.now() - customMonitorCache.at < CUSTOM_MONITOR_TTL_MS) return;
  if (!force && customMonitorLoading) return customMonitorLoading;
  customMonitorLoading = (async () => {
    try {
      const col = await getCollection<StatusMonitorRow>(STATUS_MONITORS_COLLECTION);
      const rows = col ? await col.find({}, { projection: { _id: 0 } }).sort({ createdAt: 1 }).toArray() : [];
      customMonitorCache = { at: Date.now(), rows };
    } catch (err) {
      // Keep serving the last list (or none) rather than failing the page.
      if (process.env.NODE_ENV !== "production") console.warn("[status] loading monitors failed:", err);
    } finally {
      customMonitorLoading = null;
    }
  })();
  return customMonitorLoading;
}

/** Saved monitors, paused included, as last loaded. */
export function getCustomMonitorRows(): StatusMonitorRow[] {
  return customMonitorCache?.rows ?? [];
}
