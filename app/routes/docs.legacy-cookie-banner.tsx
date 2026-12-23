import { redirect } from "react-router";

import type { Route } from "./+types/docs.legacy-cookie-banner";

/**
 * Consents docs moved from /docs/cookie-banner/… to /docs/consents/… because content blockers
 * (EasyList Cookie's `/cookie-banner/*` rule) block requests to any URL containing that path.
 * Old links, bookmarks and search results get a permanent redirect, locale prefix and query kept.
 */
export function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/docs\/cookie-banner(?=\/|$)/, "/docs/consents");
  return redirect(`${pathname}${url.search}`, 301);
}

export default function LegacyCookieBannerDocsRedirect() {
  return null;
}
