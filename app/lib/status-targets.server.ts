import { getCollection } from "~/lib/mongodb.server";
import { STATUS_MONITORS_COLLECTION } from "~/lib/mongodb-schema.server";

export type StatusTarget = {
  id: string;
  name: string;
  url: string;
  /** Default GET. HEAD avoids downloading large static assets. */
  method?: "GET" | "HEAD";
};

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
      const method = o.method === "HEAD" || o.method === "GET" ? o.method : undefined;
      if (!id || !name || !url) continue;
      try {
        new URL(url);
      } catch {
        continue;
      }
      out.push(method ? { id, name, url, method } : { id, name, url });
    }
    return out.length ? out : null;
  } catch {
    return null;
  }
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
    name: "Spam protection widget (shield-widget)",
    url: "https://analytics.consentsmanagement.com/api/shield-widget",
    method: "HEAD",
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
    .map((m) => ({ id: m.id, name: m.name, url: m.url, ...(m.method === "HEAD" ? { method: "HEAD" as const } : {}) }));
  return [...base, ...custom];
}

/** Monitors from code and env only (not the database). */
export function getConfiguredStatusTargets(): (StatusTarget & { source: "builtin" | "env" })[] {
  const fullOverride = parseTargetsJson(process.env.STATUS_CHECK_TARGETS_JSON);
  if (fullOverride?.length) return fullOverride.map((t) => ({ ...t, source: "env" as const }));
  const extra = parseTargetsJson(process.env.STATUS_CHECK_EXTRA_JSON) ?? [];
  return [...DEFAULT_TARGETS.map((t) => ({ ...t, source: "builtin" as const })), ...extra.map((t) => ({ ...t, source: "env" as const }))];
}

/* ───────── Monitors added from the ops pages (MongoDB) ───────── */

export type StatusMonitorRow = {
  id: string;
  name: string;
  url: string;
  method: "GET" | "HEAD";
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
