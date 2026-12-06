import { NavLink, Outlet, useLoaderData, useLocation } from "react-router";

import type { Route } from "./+types/account.layout";
import {
  getLocaleFromPathname,
  stripLocalePrefix,
  withLocalePrefix,
} from "~/lib/i18n/localized-path";
import { translatePath } from "~/lib/i18n/messages";
import { getPortalAccountSnapshot } from "~/lib/portal-account.server";
import { publicAccountToResolved } from "~/lib/portal-user.server";

export async function loader({ request }: Route.LoaderArgs) {
  const locale = getLocaleFromPathname(new URL(request.url).pathname);
  const { account } = await getPortalAccountSnapshot(request);
  const signedInOnServer = publicAccountToResolved(account) != null;
  /**
   * Resolve copy in the loader so the document embeds final strings. Calling `translatePath` only on
   * the client during hydration has produced English fallbacks (e.g. “Account” vs “Konto”) while
   * client-side `translatePath` could fall back to English during hydration; embedding strings avoids that.
   *
   * `signedInOnServer` is embedded here so SSR and the first client paint use the same payload.
   */
  return {
    locale,
    signedInOnServer,
    layoutTitle: translatePath(locale, "account.layoutTitle"),
    layoutDescription: translatePath(locale, "account.layoutDescription"),
    tabProfile: translatePath(locale, "nav.profile"),
    tabApiKeys: translatePath(locale, "nav.apiKeys"),
  };
}

const tabClass = ({ isActive }: { isActive: boolean }) =>
  [
    "-mb-px border-b-2 px-1 pb-3 text-sm font-medium transition-colors",
    isActive
      ? "border-brand text-fg"
      : "border-transparent text-fg-muted hover:border-line-strong hover:text-fg",
  ].join(" ");

export default function AccountLayout() {
  const {
    locale,
    signedInOnServer,
    layoutTitle,
    layoutDescription,
    tabProfile,
    tabApiKeys,
  } = useLoaderData<typeof loader>();
  const lp = (path: string) => withLocalePrefix(path, locale);
  const { pathname } = useLocation();
  /** Login brings its own two-column layout; skip the account heading and tabs. */
  if (stripLocalePrefix(pathname).replace(/\/+$/, "") === "/account/login") {
    return <Outlet />;
  }
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
        {layoutTitle}
      </h1>
      <p className="mt-3 text-base text-fg-muted">
        {layoutDescription}
      </p>
      {/* One stable wrapper: avoids sibling swap (tabs vs outlet) that confused HMR + hydration. */}
      <div className="mt-8">
        {signedInOnServer ? (
          <nav
            className="mb-8 flex flex-wrap gap-6 border-b border-line"
            aria-label={layoutTitle}
          >
            <NavLink to={lp("/account/profile")} className={tabClass}>
              {tabProfile}
            </NavLink>
            <NavLink to={lp("/account/api-keys")} className={tabClass}>
              {tabApiKeys}
            </NavLink>
          </nav>
        ) : null}
        <Outlet />
      </div>
    </div>
  );
}
