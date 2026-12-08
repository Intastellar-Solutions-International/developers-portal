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
import { SHIELD_PRODUCT_NAME } from "~/lib/shield";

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
    navAria: translatePath(locale, "account.navAria"),
    tabs: [
      { to: "/account", label: translatePath(locale, "account.navOverview"), end: true },
      { to: "/account/profile", label: translatePath(locale, "nav.profile"), end: false },
      { to: "/account/api-keys", label: translatePath(locale, "nav.apiKeys"), end: false },
      { to: "/account/shield", label: SHIELD_PRODUCT_NAME, end: false },
    ],
  };
}

const sideLinkClass = ({ isActive }: { isActive: boolean }) =>
  [
    "block whitespace-nowrap rounded-md px-3 py-2 text-sm transition-colors",
    isActive
      ? "bg-accent-soft font-medium text-accent"
      : "text-fg-muted hover:bg-subtle hover:text-fg",
  ].join(" ");

export default function AccountLayout() {
  const { locale, signedInOnServer, layoutTitle, layoutDescription, navAria, tabs } =
    useLoaderData<typeof loader>();
  const lp = (path: string) => withLocalePrefix(path, locale);
  const { pathname } = useLocation();
  /** Login brings its own two-column layout; skip the account heading and nav. */
  if (stripLocalePrefix(pathname).replace(/\/+$/, "") === "/account/login") {
    return <Outlet />;
  }
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="grid gap-8 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
            {layoutTitle}
          </h1>
          <p className="mt-2 text-sm text-fg-muted">{layoutDescription}</p>
          {signedInOnServer ? (
            <nav
              className="-mx-4 mt-6 overflow-x-auto px-4 lg:mx-0 lg:overflow-visible lg:px-0"
              aria-label={navAria}
            >
              <ul className="flex gap-1 lg:flex-col">
                {tabs.map((tab) => (
                  <li key={tab.to}>
                    <NavLink to={lp(tab.to)} end={tab.end} className={sideLinkClass}>
                      {tab.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
        </div>
        {/* One stable wrapper: avoids sibling swap (nav vs outlet) that confused HMR + hydration. */}
        <div className="min-w-0">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
