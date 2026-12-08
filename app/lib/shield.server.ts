import type { Locale } from "~/lib/i18n/locale";
import { interpolate, translatePath } from "~/lib/i18n/messages";
import type { ResolvedPortalUser } from "~/lib/portal-user.server";

import { SHIELD_PRODUCT_NAME, type ShieldSite } from "./shield";

/**
 * Server-only client for Shield key management. inta.dev authenticates to the platform with
 * a service secret (`SHIELD_PORTAL_KEY`) and names the owner from the portal session, so any
 * signed-in user (GitHub or Intastellar) gets their own keys without an organisation.
 * Never log or return the service secret.
 */

const REQUEST_TIMEOUT_MS = 10_000;

function shieldApiBase(): string {
  const raw = process.env.SHIELD_API_BASE?.trim();
  return (raw || "https://www.intastellarconsents.com").replace(/\/+$/, "");
}

function shieldApiSecret(): string | null {
  return process.env.SHIELD_PORTAL_KEY?.trim() || null;
}

export function isShieldConfigured(): boolean {
  return shieldApiSecret() != null;
}

/** Who the keys belong to. Built from the session only, never from the request body. */
export type ShieldOwner = { ownerId: string; email: string };

/** Null without a portal account id (keys are owned per inta.dev account). */
export function shieldOwnerForUser(user: ResolvedPortalUser): ShieldOwner | null {
  if (!user.accountId || !user.email) return null;
  return { ownerId: `user:${user.accountId.toHexString()}`, email: user.email };
}

export type ShieldResult<T> =
  | { ok: true; data: T }
  /** `status` 0 = network error, timeout, or no service secret configured */
  | { ok: false; status: number; error?: string };

async function shieldRequest(
  owner: ShieldOwner,
  init: { method: "GET" } | { method: "POST"; body: unknown },
): Promise<ShieldResult<unknown>> {
  const secret = shieldApiSecret();
  if (!secret) return { ok: false, status: 0 };
  let res: Response;
  try {
    res = await fetch(`${shieldApiBase()}/api/shield-sites`, {
      method: init.method,
      headers: {
        Authorization: `Bearer ${secret}`,
        "X-Shield-Owner": owner.ownerId,
        "X-User-Email": owner.email,
        "Content-Type": "application/json",
      },
      body: init.method === "POST" ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, status: 0 };
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* empty or non-JSON body */
  }
  if (!res.ok) {
    const error =
      body && typeof body === "object" && typeof (body as { error?: unknown }).error === "string"
        ? (body as { error: string }).error
        : undefined;
    return { ok: false, status: res.status, error };
  }
  return { ok: true, data: body };
}

function asString(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "";
}

function asCount(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0;
}

function parseSite(raw: unknown): ShieldSite | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const id = asString(o.id);
  if (!id) return null;
  const last30 = (o.last30 && typeof o.last30 === "object" ? o.last30 : {}) as Record<string, unknown>;
  const reasons: Record<string, number> = {};
  if (last30.reasons && typeof last30.reasons === "object") {
    for (const [k, v] of Object.entries(last30.reasons as Record<string, unknown>)) {
      if (asCount(v) > 0) reasons[k] = asCount(v);
    }
  }
  return {
    id,
    label: asString(o.label),
    domains: Array.isArray(o.domains) ? o.domains.map(asString).filter(Boolean) : [],
    siteKey: asString(o.siteKey),
    secretPrefix: asString(o.secretPrefix),
    secretViewable: o.secretViewable === true,
    createdAt: asString(o.createdAt),
    last30: { passed: asCount(last30.passed), blocked: asCount(last30.blocked), reasons },
  };
}

function parseSites(v: unknown): ShieldSite[] {
  return Array.isArray(v) ? v.map(parseSite).filter((s): s is ShieldSite => s != null) : [];
}

export async function listShieldSites(owner: ShieldOwner): Promise<ShieldResult<ShieldSite[]>> {
  const r = await shieldRequest(owner, { method: "GET" });
  if (!r.ok) return r;
  return { ok: true, data: parseSites((r.data as { sites?: unknown } | null)?.sites) };
}

export type ShieldMutation =
  /** First visit: creates the owner's workspace and first site in one call. */
  | { action: "start"; label: string; domains: string }
  | { action: "create"; label: string; domains: string }
  | { action: "update"; id: string; label: string; domains: string }
  | { action: "rotate"; id: string }
  | { action: "reveal"; id: string }
  | { action: "revoke"; id: string };

export type ShieldMutationResult = { site: ShieldSite | null; secretKey: string | null };

export async function mutateShieldSite(
  owner: ShieldOwner,
  body: ShieldMutation,
): Promise<ShieldResult<ShieldMutationResult>> {
  const r = await shieldRequest(owner, { method: "POST", body });
  if (!r.ok) return r;
  const o = (r.data ?? {}) as Record<string, unknown>;
  return {
    ok: true,
    data: {
      site: parseSite(o.site),
      secretKey: typeof o.secretKey === "string" && o.secretKey ? o.secretKey : null,
    },
  };
}

export type ShieldFailureKind = "unsupported" | "message";

/**
 * Maps an API failure to what the page shows. 400/404/409 carry a message meant for the
 * developer (validation, "at most 25 sites", "created before secrets were kept"); 401/403
 * mean inta.dev's service secret is wrong, which the developer can't fix. A 400
 * "Unknown action" on `reveal` → the platform predates reveal (hide Show/Copy secret).
 */
export function describeShieldFailure(
  locale: Locale,
  failure: { status: number; error?: string },
  action?: ShieldMutation["action"],
): { kind: ShieldFailureKind; message: string } {
  const t = (key: string) =>
    interpolate(translatePath(locale, key), { product: SHIELD_PRODUCT_NAME });
  if (action === "reveal" && failure.status === 400 && /unknown action/i.test(failure.error ?? "")) {
    return { kind: "unsupported", message: t("shield.errRevealUnsupported") };
  }
  switch (failure.status) {
    case 400:
    case 409:
      return { kind: "message", message: failure.error || t("shield.errGeneric") };
    case 404:
      return { kind: "message", message: failure.error || t("shield.errNotFound") };
    default:
      return { kind: "message", message: t("shield.errUnavailable") };
  }
}
