import type { Route } from "./+types/api.shield.secret";
import { DEFAULT_LOCALE, isLocale } from "~/lib/i18n/locale";
import { getPortalAccountSnapshot } from "~/lib/portal-account.server";
import { publicAccountToResolved } from "~/lib/portal-user.server";
import {
  describeShieldFailure,
  mutateShieldSite,
  readIntastellarAccountToken,
} from "~/lib/shield.server";

/**
 * `POST /api/shield/secret` `{ org, id, locale }` → `{ secretKey }`.
 * JSON (not a route action) so "Copy secret" can fetch and copy in the same click.
 * The secret is only in this response: never cached, logged, or put in loader data.
 */
const noStore = { "Cache-Control": "no-store" };

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: noStore });
}

export async function loader() {
  return json({ error: "Method not allowed" }, 405);
}

export async function action({ request }: Route.ActionArgs) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  /** Same-origin JSON only: a cross-site form post can't set this content type without CORS. */
  const origin = request.headers.get("Origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return json({ error: "Forbidden" }, 403);
  }
  if (!request.headers.get("Content-Type")?.includes("application/json")) {
    return json({ error: "Expected JSON" }, 415);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const locale = typeof body.locale === "string" && isLocale(body.locale) ? body.locale : DEFAULT_LOCALE;
  const org = typeof body.org === "string" ? body.org : "";
  const id = typeof body.id === "string" ? body.id : "";
  if (!org || !id) return json({ error: "Missing org or id" }, 400);

  const { account } = await getPortalAccountSnapshot(request);
  const user = publicAccountToResolved(account);
  const token = readIntastellarAccountToken(request);
  if (!user || !token) {
    const f = describeShieldFailure(locale, { status: 401 });
    return json({ kind: f.kind, error: f.message }, 401);
  }

  const r = await mutateShieldSite(
    { token, organisationId: org, email: user.email },
    { action: "reveal", id },
  );
  if (!r.ok || !r.data.secretKey) {
    const f = r.ok
      ? describeShieldFailure(locale, { status: 500 })
      : describeShieldFailure(locale, r, "reveal");
    return json({ kind: f.kind, error: f.message }, r.ok ? 502 : r.status || 502);
  }
  return json({ secretKey: r.data.secretKey });
}
