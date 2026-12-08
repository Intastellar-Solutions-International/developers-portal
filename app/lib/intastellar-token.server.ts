/**
 * Server-side access to the Intastellar Accounts token the sign-in SDK keeps in the
 * `inta_acc` cookie. Never log the token or send it to the browser.
 */

const INTA_ACC_COOKIE = "inta_acc";
const INTASTELLAR_ACCOUNT_ISSUER = "Intastellar Account";
const VERIFY_URL = "https://apis.intastellaraccounts.com/verify";
const VERIFY_TIMEOUT_MS = 10_000;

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

/**
 * Asks Intastellar Accounts who the token belongs to (same endpoint the SDK's `verifyToken`
 * uses). Returns the normalized email, or null if the token is rejected or the call fails.
 */
export async function verifyIntastellarTokenEmail(token: string): Promise<string | null> {
  let body: unknown;
  try {
    const res = await fetch(VERIFY_URL, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    body = await res.json();
  } catch {
    return null;
  }
  const o = (body ?? {}) as { statusCode?: unknown; account?: { user?: unknown } };
  if (o.statusCode !== 200) return null;
  /** `account.user` carries the profile fields, plus phone/birthday under index 0. */
  const user = (o.account?.user ?? {}) as Record<string, unknown> & { 0?: { email?: unknown } };
  const email = typeof user.email === "string" ? user.email : user[0]?.email;
  return typeof email === "string" && email.trim() ? email.trim().toLowerCase() : null;
}
