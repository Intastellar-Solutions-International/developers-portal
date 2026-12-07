import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useRouteLoaderData } from "react-router";

import {
  ColorSchemeToggle,
  ColorSchemeToggleMobileRow,
} from "~/components/color-scheme-toggle";
import { DevelopersBrandLogo } from "~/components/developers-brand-logo";
import {
  LanguageSwitcher,
  LanguageSwitcherMobileRow,
} from "~/components/language-switcher";
import { docHref, getDefaultVersionSlug } from "~/lib/docs-versions";
import {
  intastellarUserDisplayLine,
  type IntastellarUserLike,
} from "~/lib/intastellar-user-display";
import { withLocalePrefix } from "~/lib/i18n/localized-path";
import {
  type RootLoaderData,
  useIntastellarAuth,
} from "~/providers/intastellar-auth-provider";
import { ColorSchemeProvider } from "~/providers/color-scheme-provider";
import { useI18n } from "~/providers/i18n-provider";
import { CloseIcon, ExternalLinkIcon, MenuIcon, SearchIcon } from "~/components/ui/icons";
import { ShortcutHint, useSearchShortcutLabel } from "~/components/shortcut-hint";

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  [
    "rounded-md px-3 py-2 text-sm font-medium transition-colors",
    isActive
      ? "bg-accent-soft text-accent"
      : "text-fg-muted hover:bg-subtle hover:text-accent",
  ].join(" ");

const mobileNavLinkClass = ({ isActive }: { isActive: boolean }) =>
  [
    "flex w-full items-center rounded-lg px-4 py-3 text-base font-medium transition-colors",
    isActive
      ? "bg-accent-soft text-accent"
      : "text-fg-soft hover:bg-subtle hover:text-accent",
  ].join(" ");

const headerBtnClass =
  "rounded-md px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-accent disabled:cursor-not-allowed disabled:opacity-50";

const mobileHeaderBtnClass =
  "flex w-full items-center justify-center rounded-lg px-4 py-3 text-base font-medium text-fg-soft transition-colors hover:bg-subtle hover:text-accent disabled:cursor-not-allowed disabled:opacity-50";

/** Fixed id so `aria-controls` matches SSR without `useId` (avoids hook-order drift vs auth bootstrap). */
const SITE_HEADER_MENU_PANEL_ID = "inta-site-header-menu";

const headerIconBtnClass =
  "rounded-md p-2.5 text-fg-soft transition-colors hover:bg-subtle hover:text-accent";

type PortalAccount = NonNullable<RootLoaderData["portalAccount"]>;

function splitPortalDisplayName(displayName: string): { first: string; last: string } {
  const t = displayName.trim();
  const i = t.indexOf(" ");
  if (i === -1) return { first: t || "Member", last: "" };
  return { first: t.slice(0, i), last: t.slice(i + 1).trim() };
}

function portalSessionInitials(account: PortalAccount): string {
  const { first, last } = splitPortalDisplayName(account.displayName);
  const a = first[0];
  const b = last[0];
  const pair = `${a ?? ""}${b ?? ""}`.toUpperCase();
  if (pair) return pair;
  const e = account.email.trim()[0];
  return e ? e.toUpperCase() : "?";
}

function HeaderSessionAvatar({
  account,
  className = "h-8 w-8",
}: {
  account: PortalAccount;
  className?: string;
}) {
  const src = account.avatarUrl?.trim();
  return (
    <span
      className={`flex shrink-0 overflow-hidden rounded-full bg-fg-subtle ring-2 ring-line ${className}`}
    >
      {src ? (
        <img
          src={src}
          alt=""
          className="h-full w-full object-cover"
          referrerPolicy="no-referrer"
        />
      ) : (
        <span
          className="flex h-full w-full items-center justify-center text-[0.65rem] font-semibold leading-none text-white sm:text-xs"
          aria-hidden
        >
          {portalSessionInitials(account)}
        </span>
      )}
    </span>
  );
}

function SiteHeaderInner({
  onOpenSearch,
}: {
  onOpenSearch: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const menuTitleId = SITE_HEADER_MENU_PANEL_ID;
  const { authReady, configured, logout, users } = useIntastellarAuth();
  const { t, locale } = useI18n();
  const searchShortcut = useSearchShortcutLabel();
  const lp = (path: string) => withLocalePrefix(path, locale);
  const rootLoaderData = useRouteLoaderData("root") as RootLoaderData | undefined;
  const portalAccount = rootLoaderData?.portalAccount ?? null;
  const sessionUser = users[0] as IntastellarUserLike | undefined;
  const hasSessionUser = Boolean(sessionUser?.email?.trim());
  /** Same gate as `/account/profile`: root cookie alone must not show a user until context has a row. */
  const headerAccount: PortalAccount | null = (() => {
    if (!hasSessionUser || !sessionUser) return null;
    const em = sessionUser.email.trim().toLowerCase();
    if (
      portalAccount?.email?.trim() &&
      portalAccount.email.trim().toLowerCase() === em
    ) {
      return portalAccount;
    }
    return {
      accountId: portalAccount?.accountId ?? "",
      email: sessionUser.email,
      displayName: intastellarUserDisplayLine(sessionUser),
      avatarUrl:
        typeof sessionUser.image === "string" && sessionUser.image.trim()
          ? sessionUser.image.trim()
          : undefined,
    };
  })();
  const showHeaderSession = headerAccount != null;

  const consentsDocsHref = docHref(
    locale,
    "cookie-banner",
    getDefaultVersionSlug("cookie-banner"),
  );
  const analyticsDocsHref = docHref(
    locale,
    "analytics",
    getDefaultVersionSlug("analytics"),
  );
  const accountsDocsHref = docHref(
    locale,
    "accounts-sign-in",
    getDefaultVersionSlug("accounts-sign-in"),
  );

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-line/80 bg-surface/80 backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex h-[3.75rem] max-w-7xl items-center justify-between gap-2 px-4 sm:gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
          <Link
            to={lp("/")}
            className="min-w-0 shrink-0 transition-opacity hover:opacity-90"
            title={t("nav.logoHomeTitle")}
          >
            <DevelopersBrandLogo variant="header" />
          </Link>
          <span
            className="hidden h-5 w-px shrink-0 bg-line-strong sm:block"
            aria-hidden
          />
          <a
            href="https://www.intastellarsolutions.com"
            target="_blank"
            rel="noreferrer noopener"
            className="hidden min-w-0 items-center gap-1.5 text-xs font-medium text-fg-subtle transition-colors hover:text-accent sm:inline-flex"
            title={t("nav.intastellarSolutionsTitle")}
          >
            <span className="truncate">{t("nav.intastellarSolutions")}</span>
            <ExternalLinkIcon className="size-3 shrink-0 opacity-70" />
            <span className="sr-only"> {t("nav.opensNewTab")}</span>
          </a>
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            onClick={onOpenSearch}
            title={t("nav.searchTitle", { shortcut: searchShortcut })}
            className="mr-2 hidden h-9 w-52 items-center gap-2 rounded-lg border border-line bg-surface-muted/70 pl-2.5 pr-1.5 text-sm text-fg-subtle transition-colors hover:border-line-strong hover:text-fg-soft lg:inline-flex xl:w-60"
          >
            <SearchIcon className="size-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate text-left">
              {t("nav.searchAria")}
            </span>
            <ShortcutHint className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] font-medium text-fg-faint" />
          </button>
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label={t("nav.searchAria")}
            title={t("nav.searchTitle", { shortcut: searchShortcut })}
            className={`${headerIconBtnClass} lg:hidden`}
          >
            <SearchIcon className="size-5" />
          </button>
          <span className="lg:hidden">
            <LanguageSwitcher idPrefix="inta-header-lang-sm" />
          </span>
          <span className="lg:hidden">
            <ColorSchemeToggle />
          </span>
          <button
            type="button"
            className={`${headerIconBtnClass} lg:hidden`}
            aria-expanded={menuOpen}
            aria-controls={menuTitleId}
            aria-label={menuOpen ? t("nav.closeMenu") : t("nav.openMenu")}
            onClick={() => setMenuOpen((o) => !o)}
          >
            {menuOpen ? (
              <CloseIcon className="size-5" />
            ) : (
              <MenuIcon className="size-5" />
            )}
          </button>

          <nav
            className="hidden items-center gap-0.5 lg:flex lg:gap-1"
            aria-label={t("nav.main")}
          >
            <NavLink to={lp("/docs")} className={navLinkClass}>
              {t("nav.docs")}
            </NavLink>
            <NavLink to={lp("/account/api-keys")} className={navLinkClass}>
              {t("nav.apiKeys")}
            </NavLink>
            <span className="hidden items-center gap-1 lg:inline-flex">
              <LanguageSwitcher idPrefix="inta-header-lang-lg" />
            </span>
            <span
              className="hidden items-center lg:inline-flex"
              title={t("nav.colorTheme")}
            >
              <ColorSchemeToggle />
            </span>
            {authReady && configured && !showHeaderSession ? (
              <Link to={lp("/account/login")} className={headerBtnClass}>
                {t("nav.signIn")}
              </Link>
            ) : null}
            {authReady && configured && showHeaderSession && headerAccount ? (
              <>
                <Link
                  to={lp("/account/profile")}
                  className="flex max-w-[11rem] items-center gap-2 rounded-md py-1 pl-1 pr-2 transition-colors hover:bg-subtle"
                  title={headerAccount.email}
                >
                  <HeaderSessionAvatar account={headerAccount} />
                  <span className="hidden min-w-0 truncate text-sm text-fg-soft xl:inline">
                    {splitPortalDisplayName(headerAccount.displayName).first}
                  </span>
                </Link>
                <button
                  type="button"
                  className={headerBtnClass}
                  onClick={() => void logout()}
                >
                  {t("nav.signOut")}
                </button>
              </>
            ) : null}

          </nav>
        </div>
      </div>

      {menuOpen ? (
        <div
          className="fixed inset-0 z-[90] bg-black/30 backdrop-blur-sm lg:hidden"
          role="presentation"
          onClick={() => setMenuOpen(false)}
        >
          <div
            id={menuTitleId}
            role="dialog"
            aria-modal="true"
            aria-label={t("nav.siteMenu")}
            className="absolute inset-y-0 right-0 flex w-[min(20rem,calc(100vw-1rem))] flex-col border-l border-line bg-surface shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="text-sm font-semibold text-fg">
                {t("nav.menu")}
              </p>
              <button
                type="button"
                className="rounded-md p-2 text-fg-subtle hover:bg-subtle hover:text-fg"
                aria-label={t("nav.closeMenu")}
                onClick={() => setMenuOpen(false)}
              >
                <CloseIcon className="size-5" />
              </button>
            </div>
            <nav
              className="flex flex-1 flex-col gap-1 overflow-y-auto p-3"
              aria-label={t("nav.mainNav")}
            >
              <NavLink
                to={lp("/changelog")}
                className={mobileNavLinkClass}
                title={t("nav.changelogTitle")}
                onClick={() => setMenuOpen(false)}
              >
                {t("nav.changelog")}
              </NavLink>
              <NavLink
                to={lp("/docs")}
                className={mobileNavLinkClass}
                onClick={() => setMenuOpen(false)}
              >
                {t("nav.documentation")}
              </NavLink>
              <NavLink
                to={consentsDocsHref}
                className={mobileNavLinkClass}
                onClick={() => setMenuOpen(false)}
              >
                {t("nav.intastellarConsents")}
              </NavLink>
              <NavLink
                to={analyticsDocsHref}
                className={mobileNavLinkClass}
                onClick={() => setMenuOpen(false)}
              >
                {t("nav.intastellarAnalytics")}
              </NavLink>
              <NavLink
                to={accountsDocsHref}
                className={mobileNavLinkClass}
                onClick={() => setMenuOpen(false)}
              >
                {t("nav.intastellarAccounts")}
              </NavLink>
              <NavLink
                to={lp("/account/profile")}
                className={mobileNavLinkClass}
                onClick={() => setMenuOpen(false)}
              >
                {t("nav.profile")}
              </NavLink>
              <NavLink
                to={lp("/account/api-keys")}
                className={mobileNavLinkClass}
                onClick={() => setMenuOpen(false)}
              >
                {t("nav.apiKeys")}
              </NavLink>
              <LanguageSwitcherMobileRow />
              <ColorSchemeToggleMobileRow />
            </nav>
            <div className="border-t border-line p-3">
              {authReady && configured && !showHeaderSession ? (
                <Link
                  to={lp("/account/login")}
                  className={mobileHeaderBtnClass}
                  onClick={() => setMenuOpen(false)}
                >
                  {t("nav.signIn")}
                </Link>
              ) : null}
              {authReady && configured && showHeaderSession && headerAccount ? (
                <div className="space-y-2">
                  <Link
                    to={lp("/account/profile")}
                    className="flex items-center gap-3 rounded-lg px-1 py-2 transition-colors hover:bg-subtle"
                    onClick={() => setMenuOpen(false)}
                  >
                    <HeaderSessionAvatar
                      account={headerAccount}
                      className="h-10 w-10"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-fg">
                        {splitPortalDisplayName(headerAccount.displayName).first}
                      </p>
                      <p
                        className="mt-0.5 truncate text-xs text-fg-subtle"
                        title={headerAccount.email}
                      >
                        {headerAccount.email}
                      </p>
                    </div>
                  </Link>
                  <button
                    type="button"
                    className={mobileHeaderBtnClass}
                    onClick={() => {
                      setMenuOpen(false);
                      void logout();
                    }}
                  >
                    {t("nav.signOut")}
                  </button>
                </div>
              ) : null}
              <a
                href="https://www.intastellarsolutions.com"
                target="_blank"
                rel="noreferrer noopener"
                className="mt-2 flex w-full items-center justify-center rounded-lg px-4 py-3 text-base font-medium text-fg-subtle transition-colors hover:bg-subtle hover:text-accent"
                onClick={() => setMenuOpen(false)}
              >
                {t("nav.intastellarSolutions")}
                <span className="ml-1 text-xs opacity-70" aria-hidden>
                  ↗
                </span>
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}

/** `ColorSchemeProvider` is here so theme controls always sit under the same provider as the header (avoids context loss from layout/HMR edge cases). */
export function SiteHeader(props: { onOpenSearch: () => void }) {
  return (
    <ColorSchemeProvider>
      <SiteHeaderInner {...props} />
    </ColorSchemeProvider>
  );
}
