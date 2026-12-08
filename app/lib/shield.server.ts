import type { Locale } from "~/lib/i18n/locale";
import { interpolate, translatePath } from "~/lib/i18n/messages";

import {
  SHIELD_PRODUCT_NAME,
  type ShieldOrganisation,
  type ShieldSite,
} from "./shield";

/**
 * Server-only client for Shield key management. Calls go to the platform API as the
 * signed-in developer (Intastellar Accounts token from the `inta_acc` cookie); inta.dev
 * holds no database connection or Shield secret of its own. Never log or return the token.
 */

const INTA_ACC_COOKIE = "inta_acc";
const INTASTELLAR_ACCOUNT_ISSUER = "Intastellar Account";
const ORGANISATIONS_URL =
  "https://apis.intastellarsolutions.com/analytics/settings/getOrganisation";
const REQUEST_TIMEOUT_MS = 10_000;

function shieldApiBase(): string {
  const raw = process.env.SHIELD_API_BASE?.trim();
  return (raw || "https://www.intastellarconsents.com").replace(/\/+$/, "");
}

function readCookieValues(header: string | null, name: string): string[] {
  if (!header) return [];
  const out: string[] = [];
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() !== name) continue;
    const v = part.slice(idx + 1).trim();
    if (!v) continue;
    try {
      out.push(decodeURIComponent(v));
    } catch {
      out.push(v);
    }
  }
  return out;
}

/** Accepts base64 and base64url, with or without padding. */
function decodeBase64(s: string): string | null {
  if (!/^[A-Za-z0-9+/_=-]+$/.test(s)) return null;
  try {
    return Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
  } catch {
    return null;
  }
}

function jwtPayload(jwt: string): Record<string, unknown> | null {
  const parts = jwt.split(".");
  if (parts.length !== 3) return null;
  const json = decodeBase64(parts[1]!);
  if (!json) return null;
  try {
    const v = JSON.parse(json) as unknown;
    return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function isUsableIntastellarPayload(p: Record<string, unknown> | null): boolean {
  if (!p || p.iss !== INTASTELLAR_ACCOUNT_ISSUER) return false;
  if (typeof p.exp === "number" && p.exp * 1000 < Date.now()) return false;
  return true;
}

/**
 * The sign-in SDK stores the token in `inta_acc` either as a raw JWT or as base64 of the
 * whole JWT. Both are passed on unchanged; the base64 form is decoded as a whole (never
 * split on "."), only to check the issuer and expiry.
 */
export function readIntastellarAccountToken(request: Request): string | null {
  for (const value of readCookieValues(request.headers.get("Cookie"), INTA_ACC_COOKIE)) {
    if (isUsableIntastellarPayload(jwtPayload(value))) return value;
    const decoded = decodeBase64(value);
    if (decoded && isUsableIntastellarPayload(jwtPayload(decoded))) return value;
  }
  return null;
}

export type ShieldResult<T> =
  | { ok: true; data: T }
  /** `status` 0 = network error or timeout */
  | { ok: false; status: number; error?: string };

async function requestJson(
  url: string,
  init: RequestInit,
): Promise<ShieldResult<unknown>> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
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

function parseOrganisations(body: unknown): ShieldOrganisation[] {
  let list: unknown = body;
  if (list && typeof list === "object" && !Array.isArray(list)) {
    const o = list as Record<string, unknown>;
    list = o.organisations ?? o.data;
  }
  if (!Array.isArray(list)) return [];
  const out: ShieldOrganisation[] = [];
  for (const row of list) {
    if (!row || typeof row !== "object") continue;
    const o = row as Record<string, unknown>;
    const id = asString(o.id);
    if (!id) continue;
    out.push({ id, name: asString(o.name).trim() || id });
  }
  return out;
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

export async function listOrganisations(
  token: string,
  email: string,
): Promise<ShieldResult<ShieldOrganisation[]>> {
  const r = await requestJson(ORGANISATIONS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ organisationMember: email }),
  });
  return r.ok ? { ok: true, data: parseOrganisations(r.data) } : r;
}

export type ShieldCaller = { token: string; organisationId: string; email: string };

function shieldHeaders(c: ShieldCaller): HeadersInit {
  return {
    Authorization: `Bearer ${c.token}`,
    Organisation: c.organisationId,
    "X-User-Email": c.email,
    "Content-Type": "application/json",
  };
}

export async function listShieldSites(c: ShieldCaller): Promise<ShieldResult<ShieldSite[]>> {
  const r = await requestJson(`${shieldApiBase()}/api/shield-sites`, {
    method: "GET",
    headers: shieldHeaders(c),
  });
  if (!r.ok) return r;
  const sites = (r.data as { sites?: unknown } | null)?.sites;
  return {
    ok: true,
    data: Array.isArray(sites) ? sites.map(parseSite).filter((s): s is ShieldSite => s != null) : [],
  };
}

export type ShieldMutation =
  | { action: "create"; label: string; domains: string }
  | { action: "update"; id: string; label: string; domains: string }
  | { action: "rotate"; id: string }
  | { action: "reveal"; id: string }
  | { action: "revoke"; id: string };

export type ShieldMutationResult = { site: ShieldSite | null; secretKey: string | null };

export async function mutateShieldSite(
  c: ShieldCaller,
  body: ShieldMutation,
): Promise<ShieldResult<ShieldMutationResult>> {
  const r = await requestJson(`${shieldApiBase()}/api/shield-sites`, {
    method: "POST",
    headers: shieldHeaders(c),
    body: JSON.stringify(body),
  });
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

export type ShieldFailureKind = "reauth" | "unsupported" | "message";

/**
 * Maps an API failure to what the page shows. 401 → sign in again; 400 "Unknown action"
 * on `reveal` → the platform predates reveal (hide Show/Copy secret).
 */
export function describeShieldFailure(
  locale: Locale,
  failure: { status: number; error?: string },
  action?: ShieldMutation["action"],
): { kind: ShieldFailureKind; message: string } {
  const t = (key: string) =>
    interpolate(translatePath(locale, key), { product: SHIELD_PRODUCT_NAME });
  if (failure.status === 401) return { kind: "reauth", message: t("shield.reauthBody") };
  if (action === "reveal" && failure.status === 400 && /unknown action/i.test(failure.error ?? "")) {
    return { kind: "unsupported", message: t("shield.errRevealUnsupported") };
  }
  switch (failure.status) {
    case 0:
      return { kind: "message", message: t("shield.errUnavailable") };
    case 400:
      return { kind: "message", message: failure.error || t("shield.errGeneric") };
    case 403:
      return { kind: "message", message: t("shield.errForbidden") };
    case 404:
      return { kind: "message", message: t("shield.errNotFound") };
    case 409:
      return { kind: "message", message: t("shield.errRevealOld") };
    default:
      return {
        kind: "message",
        message: failure.status >= 500 ? t("shield.errUnavailable") : failure.error || t("shield.errGeneric"),
      };
  }
}
