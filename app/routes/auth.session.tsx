import { ObjectId } from "mongodb";
import { data } from "react-router";

import type { Route } from "./+types/auth.session";
import { portalSessionFromIntastellarUserJson } from "~/lib/intastellar-portal-session.server";
import {
  readIntastellarAccountToken,
  verifyIntastellarTokenEmail,
} from "~/lib/intastellar-token.server";
import { isMongoConfigured } from "~/lib/mongodb.server";
import {
  serializePortalSessionClearCookie,
  serializeSsoSnapshotClearCookie,
} from "~/lib/portal-session.server";
import { commitPortalSession, getPortalSession } from "~/sessions.server";
import {
  ensureUserFromIntastellar,
  linkIntastellarIdentityToPortalAccount,
} from "~/lib/user-accounts.server";

export function loader() {
  return new Response(null, { status: 404 });
}

/**
 * POST JSON `{ "user": IntastellarUser }` from the SDK (`loginCallback` or synced `users[0]`).
 * No Intastellar token verification on this server — identity is taken from `user` and stored
 * in a signed HttpOnly session (https://reactrouter.com/explanation/sessions-and-cookies).
 */
export async function action({ request }: Route.ActionArgs) {
  if (request.method !== "POST") {
    return new Response(null, { status: 405 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return data({ ok: false as const, error: "invalid_json" }, { status: 400 });
  }

  const parsed = body as { user?: unknown; link?: unknown };

  /**
   * `link: true` ("Connect Intastellar account"): attach the Intastellar login to the account
   * that is already signed in instead of switching to it. The email comes from verifying the
   * `inta_acc` token server-side, not from the posted `user`. Without a portal account to link
   * to, fall through to a normal sign-in.
   */
  if (parsed.link === true && isMongoConfigured()) {
    const current = await getPortalSession(request.headers.get("Cookie"));
    const accountIdHex = current.get("accountId")?.trim();
    let accountId: ObjectId | null = null;
    try {
      accountId = accountIdHex ? new ObjectId(accountIdHex) : null;
    } catch {
      accountId = null;
    }
    if (accountId) {
      const token = readIntastellarAccountToken(request);
      const email = token ? await verifyIntastellarTokenEmail(token) : null;
      if (!email) {
        return data({ ok: false as const, error: "verify_failed" }, { status: 401 });
      }
      const linked = await linkIntastellarIdentityToPortalAccount(accountId, email);
      if (!linked.ok) {
        return data({ ok: false as const, error: linked.error }, { status: 409 });
      }
      return data({ ok: true as const, linked: true as const });
    }
  }

  const portalProfile = portalSessionFromIntastellarUserJson(parsed.user);
  if (!portalProfile) {
    return data({ ok: false as const, error: "invalid_user" }, { status: 400 });
  }

  const portalSession = await getPortalSession(request.headers.get("Cookie"));
  portalSession.set("email", portalProfile.email);
  portalSession.set("displayName", portalProfile.displayName);
  if (portalProfile.imageUrl) {
    portalSession.set("avatarUrl", portalProfile.imageUrl);
  } else {
    portalSession.unset("avatarUrl");
  }

  const headers = new Headers();

  if (!isMongoConfigured()) {
    portalSession.unset("accountId");
    headers.append("Set-Cookie", await commitPortalSession(request, portalSession));
    headers.append("Set-Cookie", serializePortalSessionClearCookie(request));
    headers.append("Set-Cookie", serializeSsoSnapshotClearCookie(request));
    return data({ ok: true as const }, { headers });
  }

  const accountId = await ensureUserFromIntastellar(portalProfile);
  if (!accountId) {
    portalSession.unset("accountId");
    headers.append("Set-Cookie", await commitPortalSession(request, portalSession));
    headers.append("Set-Cookie", serializePortalSessionClearCookie(request));
    headers.append("Set-Cookie", serializeSsoSnapshotClearCookie(request));
    return data({ ok: true as const }, { headers });
  }

  portalSession.set("accountId", accountId.toHexString());
  headers.append("Set-Cookie", await commitPortalSession(request, portalSession));
  headers.append("Set-Cookie", serializePortalSessionClearCookie(request));
  headers.append("Set-Cookie", serializeSsoSnapshotClearCookie(request));
  return data({ ok: true as const }, { headers });
}

export default function AuthSession() {
  return null;
}
