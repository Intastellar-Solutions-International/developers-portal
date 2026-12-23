import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Link, NavLink, useLocation, useRouteLoaderData } from "react-router";

import { ColorSchemeIconButton } from "~/components/color-scheme-toggle";
import { DevelopersBrandLogo } from "~/components/developers-brand-logo";
import {
  LanguageSwitcher,
  LanguageSwitcherMobileRow,
} from "~/components/language-switcher";
import { statusDotClass, useStatusSnapshot } from "~/components/status-footer-link";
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
import {
  ArrowRightIcon,
  ChevronDownIcon,
  CloseIcon,
  ExternalLinkIcon,
  MenuIcon,
  SearchIcon,
} from "~/components/ui/icons";
import { ShortcutHint, useSearchShortcutLabel } from "~/components/shortcut-hint";
import { HeaderSearch } from "~/components/header-search";
import type { SearchDocument } from "~/lib/search-index.server";

export type SiteHeaderProps = {
  onOpenSearch: () => void;
  searchOpen: boolean;
  onCloseSearch: () => void;
  searchDocuments: SearchDocument[];
  searchLoading: boolean;
  onSearchNavigate: (href: string) => void;
};

/** Fixed id so `aria-controls` matches SSR without `useId` (avoids hook-order drift vs auth bootstrap). */
const SITE_HEADER_MENU_PANEL_ID = "inta-site-header-menu";
const PRODUCTS_PANEL_ID = "inta-site-header-products";
const ACCOUNT_PANEL_ID = "inta-site-header-account";

const HELP_CENTER_URL = "https://help.intastellar.eu/";
const COMPANY_URL = "https://intastellar.eu";

type PortalAccount = NonNullable<RootLoaderData["portalAccount"]>;

type ProductEntry = {
  slug: string;
  nameKey: string;
  blurbKey: string;
  mark: string;
  /** `?platform=` value on /changelog */
  changelog: string;
};

const PRODUCTS: ProductEntry[] = [
  { slug: "cookie-banner", nameKey: "nav.intastellarConsents", blurbKey: "nav.consentsBlurb", mark: "/images/products/consents.svg", changelog: "consents" },
  { slug: "analytics", nameKey: "nav.intastellarAnalytics", blurbKey: "nav.analyticsBlurb", mark: "/images/products/analytics.svg", changelog: "analytics" },
  { slug: "shield", nameKey: "nav.intastellarShield", blurbKey: "nav.shieldBlurb", mark: "/images/products/shield.svg", changelog: "shield" },
  { slug: "accounts-sign-in", nameKey: "nav.intastellarAccounts", blurbKey: "nav.accountsBlurb", mark: "/images/products/accounts.svg", changelog: "signin" },
];

function splitPortalDisplayName(displayName: string): { first: string; last: string } {
  const t = displayName.trim();
  const i = t.indexOf(" ");
  if (i === -1) return { first: t || "Member", last: "" };
  return { first: t.slice(0, i), last: t.slice(i + 1).trim() };
}

function portalSessionInitials(account: PortalAccount): string {
  const { first, last } = splitPortalDisplayName(account.displayName);
  const pair = `${first[0] ?? ""}${last[0] ?? ""}`.toUpperCase();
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
    <span className={`flex shrink-0 overflow-hidden rounded-full bg-fg-subtle ring-1 ring-line ${className}`}>
      {src ? (
        <img src={src} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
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

/** Closes a popover on outside pointer-down, Escape (returning focus to its trigger) and navigation. */
function usePopover(
  rootRef: RefObject<HTMLElement | null>,
  triggerRef: RefObject<HTMLButtonElement | null>,
) {
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname, location.search]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, rootRef, triggerRef]);

  return [open, setOpen] as const;
}

/** Top-level nav item; the active one gets a brand bar on the header's bottom edge. */
function HeaderNavItem({ to, active, children }: { to: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={[
        "relative flex h-full items-center whitespace-nowrap px-3 text-sm font-medium transition-colors",
        active ? "text-fg" : "text-fg-muted hover:text-fg",
      ].join(" ")}
    >
      {children}
      <span
        className={`absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-brand transition-opacity ${active ? "opacity-100" : "opacity-0"}`}
        aria-hidden
      />
    </Link>
  );
}

function ResourceLink({
  to,
  external,
  children,
}: {
  to: string;
  external?: boolean;
  children: ReactNode;
}) {
  const className =
    "flex items-center gap-2 rounded-md px-2.5 py-2 text-sm text-fg-soft transition-colors hover:bg-surface hover:text-fg";
  return external ? (
    <a href={to} target="_blank" rel="noreferrer noopener" className={className}>
      {children}
      <ExternalLinkIcon className="ml-auto size-3.5 text-fg-faint" />
    </a>
  ) : (
    <Link to={to} className={className}>
      {children}
    </Link>
  );
}

function ProductsMenu({ productDocsHref, active }: { productDocsHref: (slug: string) => string; active: boolean }) {
  const { t, locale } = useI18n();
  const lp = (path: string) => withLocalePrefix(path, locale);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = usePopover(rootRef, triggerRef);
  const status = useStatusSnapshot();

  return (
    <div ref={rootRef} className="relative flex h-full items-center">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={PRODUCTS_PANEL_ID}
        onClick={() => setOpen((o) => !o)}
        className={[
          "relative flex h-full items-center gap-1 whitespace-nowrap px-3 text-sm font-medium transition-colors",
          open || active ? "text-fg" : "text-fg-muted hover:text-fg",
        ].join(" ")}
      >
        {t("nav.products")}
        <ChevronDownIcon className={`size-3.5 text-fg-faint transition-transform ${open ? "rotate-180" : ""}`} />
        <span
          className={`absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-brand transition-opacity ${active ? "opacity-100" : "opacity-0"}`}
          aria-hidden
        />
      </button>
      {open ? (
        <div
          id={PRODUCTS_PANEL_ID}
          className="absolute left-0 top-full mt-px grid w-[46rem] grid-cols-[minmax(0,1fr)_14rem] overflow-hidden rounded-b-xl border border-t-0 border-line bg-surface shadow-xl"
        >
          <ul className="grid grid-cols-2 gap-1 p-3">
            {PRODUCTS.map((p) => (
              <li key={p.slug} className="group relative rounded-lg p-3 transition-colors hover:bg-surface-muted">
                <Link to={productDocsHref(p.slug)} className="flex items-start gap-3 after:absolute after:inset-0">
                  <span className="flex h-7 w-10 shrink-0 items-center justify-center">
                    <img src={p.mark} alt="" aria-hidden="true" className="max-h-full max-w-full" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-fg">{t(p.nameKey)}</span>
                    <span className="mt-0.5 block text-[13px] leading-snug text-fg-subtle">{t(p.blurbKey)}</span>
                  </span>
                </Link>
                {/* Sits above the card-wide link so it stays clickable. */}
                <div className="relative mt-2.5 flex gap-3 pl-[3.25rem] text-xs font-medium">
                  <Link to={productDocsHref(p.slug)} className="text-accent hover:text-accent-hover">
                    {t("nav.productDocs")}
                  </Link>
                  <Link to={lp(`/changelog?platform=${p.changelog}`)} className="text-fg-subtle hover:text-fg">
                    {t("nav.productChangelog")}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
          <div className="flex flex-col border-l border-line bg-surface-muted p-3">
            <p className="px-2.5 pt-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-fg-faint">
              {t("nav.resources")}
            </p>
            <ResourceLink to={docHref(locale, "api", getDefaultVersionSlug("api"))}>{t("nav.apiReference")}</ResourceLink>
            <ResourceLink to={lp("/changelog")}>{t("nav.changelog")}</ResourceLink>
            <ResourceLink to={lp("/status")}>
              <span className={`size-1.5 rounded-full ${statusDotClass(status)}`} aria-hidden />
              {t("nav.systemStatus")}
            </ResourceLink>
            <ResourceLink to={HELP_CENTER_URL} external>
              {t("nav.helpCenter")}
            </ResourceLink>
            <div className="mt-auto border-t border-line pt-2">
              <ResourceLink to={COMPANY_URL} external>
                intastellar.eu
              </ResourceLink>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function AccountMenu({ account, onSignOut }: { account: PortalAccount; onSignOut: () => void }) {
  const { t, locale } = useI18n();
  const lp = (path: string) => withLocalePrefix(path, locale);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = usePopover(rootRef, triggerRef);
  const itemClass =
    "flex w-full items-center rounded-md px-2.5 py-2 text-left text-sm text-fg-soft transition-colors hover:bg-subtle hover:text-fg";

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={ACCOUNT_PANEL_ID}
        aria-label={t("nav.accountMenu")}
        title={account.email}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 rounded-full p-0.5 pr-2 transition-colors hover:bg-subtle"
      >
        <HeaderSessionAvatar account={account} />
        <ChevronDownIcon className={`size-3.5 text-fg-faint transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <div
          id={ACCOUNT_PANEL_ID}
          className="absolute right-0 top-full mt-2 w-64 overflow-hidden rounded-xl border border-line bg-surface shadow-xl"
        >
          <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
            <HeaderSessionAvatar account={account} className="h-10 w-10" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-fg">{account.displayName}</p>
              <p className="truncate text-xs text-fg-subtle">{account.email}</p>
            </div>
          </div>
          <div className="p-1.5">
            <Link to={lp("/account")} className={itemClass}>{t("nav.account")}</Link>
            <Link to={lp("/account/profile")} className={itemClass}>{t("nav.profile")}</Link>
            <Link to={lp("/account/api-keys")} className={itemClass}>{t("nav.apiKeys")}</Link>
            <Link to={lp("/account/shield")} className={itemClass}>{t("nav.shieldKeys")}</Link>
          </div>
          <div className="border-t border-line p-1.5">
            <button
              type="button"
              className={itemClass}
              onClick={() => {
                setOpen(false);
                onSignOut();
              }}
            >
              {t("nav.signOut")}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SiteHeaderInner({
  onOpenSearch,
  searchOpen,
  onCloseSearch,
  searchDocuments,
  searchLoading,
  onSearchNavigate,
}: SiteHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const { authReady, configured, logout, users } = useIntastellarAuth();
  const { t, locale } = useI18n();
  const searchShortcut = useSearchShortcutLabel();
  const status = useStatusSnapshot();
  const lp = (path: string) => withLocalePrefix(path, locale);
  const rootLoaderData = useRouteLoaderData("root") as RootLoaderData | undefined;
  const portalAccount = rootLoaderData?.portalAccount ?? null;
  const sessionUser = users[0] as IntastellarUserLike | undefined;
  const hasSessionUser = Boolean(sessionUser?.email?.trim());
  /** Same gate as `/account/profile`: root cookie alone must not show a user until context has a row. */
  const headerAccount: PortalAccount | null = (() => {
    if (!hasSessionUser || !sessionUser) return null;
    const em = sessionUser.email.trim().toLowerCase();
    if (portalAccount?.email?.trim() && portalAccount.email.trim().toLowerCase() === em) {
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
  const authKnown = authReady && configured;
  const signedIn = authKnown && headerAccount != null;
  const signedOut = authKnown && headerAccount == null;

  const productDocsHref = (slug: string) => docHref(locale, slug, getDefaultVersionSlug(slug));
  const apiDocsHref = productDocsHref("api");

  // Locale prefixes (/de/docs…) are stripped before matching sections.
  const path = location.pathname.replace(/^\/(da|de|fr|nl|pt-br)(?=\/|$)/, "") || "/";
  const inApiDocs = path.startsWith("/docs/api");
  const inDocs = path.startsWith("/docs") && !inApiDocs;
  const inProductDocs = PRODUCTS.some((p) => path.startsWith(`/docs/${p.slug}`));
  const inChangelog = path.startsWith("/changelog") || path.startsWith("/consents/changelog");

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (searchOpen) setMenuOpen(false);
  }, [searchOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const mobileLinkClass = ({ isActive }: { isActive: boolean }) =>
    [
      "flex items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] font-medium transition-colors",
      isActive ? "bg-accent-soft text-fg" : "text-fg-soft hover:bg-subtle hover:text-fg",
    ].join(" ");

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-line/80">
      {/* The blur sits on its own layer: backdrop-filter on <header> would make it the containing
          block for the fixed mobile menu and clip that menu to the header's height. */}
      <div className="absolute inset-0 -z-10 bg-surface/85 backdrop-blur-xl backdrop-saturate-150" aria-hidden />
      <div className="mx-auto flex h-[3.75rem] max-w-7xl items-center gap-2 px-4 sm:gap-4">
        <Link
          to={lp("/")}
          className="shrink-0 transition-opacity hover:opacity-90"
          title={t("nav.logoHomeTitle")}
        >
          <DevelopersBrandLogo variant="header" />
        </Link>

        {searchOpen ? (
          <div className="ml-1 flex min-w-0 flex-1 items-center sm:ml-2 xl:ml-4">
            <HeaderSearch
              open={searchOpen}
              onClose={onCloseSearch}
              documents={searchDocuments}
              loading={searchLoading}
              onNavigate={onSearchNavigate}
            />
          </div>
        ) : (
          <nav className="ml-2 hidden h-full items-stretch lg:flex xl:ml-4" aria-label={t("nav.main")}>
            <ProductsMenu productDocsHref={productDocsHref} active={inProductDocs} />
            <HeaderNavItem to={lp("/docs")} active={inDocs && !inProductDocs}>
              {t("nav.docs")}
            </HeaderNavItem>
            <HeaderNavItem to={apiDocsHref} active={inApiDocs}>
              {t("nav.apiReference")}
            </HeaderNavItem>
            <HeaderNavItem to={lp("/changelog")} active={inChangelog}>
              {t("nav.changelog")}
            </HeaderNavItem>
          </nav>
        )}

        <div className={`flex shrink-0 items-center gap-1 sm:gap-1.5 ${searchOpen ? "" : "ml-auto"}`}>
          {/* Icon only below xl; from xl a compact pill with the shortcut. A full-width field didn't fit
              the longer German and French nav labels. Hidden while the search field is open. */}
          {!searchOpen ? (
          <>
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label={t("nav.searchAria")}
            title={t("nav.searchTitle", { shortcut: searchShortcut })}
            className="inline-flex h-9 items-center gap-2 rounded-lg px-2 text-fg-muted transition-colors hover:bg-subtle hover:text-fg xl:border xl:border-line xl:bg-surface-muted/70 xl:pr-1.5 xl:pl-2.5 xl:hover:border-line-strong"
          >
            <SearchIcon className="size-[18px] xl:size-4" />
            <ShortcutHint className="hidden rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] font-medium text-fg-faint xl:inline" />
          </button>

          <div className="hidden items-center gap-0.5 lg:flex">
            <LanguageSwitcher idPrefix="inta-header-lang" ghost />
            <ColorSchemeIconButton />
          </div>
          </>
          ) : null}

          <div className="hidden items-center gap-2 lg:flex">
            {!searchOpen ? <span className="mx-1.5 h-5 w-px bg-line-strong" aria-hidden /> : null}
            {signedOut ? (
              <>
                <Link
                  to={lp("/account/login")}
                  className="whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
                >
                  {t("nav.signIn")}
                </Link>
                <Link to={lp("/account/api-keys")} className="btn-primary hidden whitespace-nowrap px-3.5 py-2 text-sm xl:inline-flex">
                  {t("nav.getApiKeys")}
                </Link>
              </>
            ) : null}
            {signedIn && headerAccount ? (
              <AccountMenu account={headerAccount} onSignOut={() => void logout()} />
            ) : null}
          </div>

          <button
            type="button"
            hidden={searchOpen}
            className="grid size-9 place-items-center rounded-lg text-fg-muted transition-colors hover:bg-subtle hover:text-fg lg:hidden"
            aria-expanded={menuOpen}
            aria-controls={SITE_HEADER_MENU_PANEL_ID}
            aria-label={menuOpen ? t("nav.closeMenu") : t("nav.openMenu")}
            onClick={() => setMenuOpen((o) => !o)}
          >
            {menuOpen ? <CloseIcon className="size-5" /> : <MenuIcon className="size-5" />}
          </button>
        </div>
      </div>

      {menuOpen ? (
        <div
          id={SITE_HEADER_MENU_PANEL_ID}
          role="dialog"
          aria-modal="true"
          aria-label={t("nav.siteMenu")}
          className="fixed inset-x-0 top-[3.75rem] bottom-0 z-[90] flex flex-col overflow-y-auto border-t border-line bg-surface lg:hidden"
        >
          <div className="mx-auto w-full max-w-xl flex-1 px-4 py-5">
            <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-fg-faint">
              {t("nav.products")}
            </p>
            <ul className="space-y-0.5">
              {PRODUCTS.map((p) => (
                <li key={p.slug}>
                  <NavLink to={productDocsHref(p.slug)} className={mobileLinkClass}>
                    <span className="flex h-6 w-9 shrink-0 items-center justify-center">
                      <img src={p.mark} alt="" aria-hidden="true" className="max-h-full max-w-full" />
                    </span>
                    <span className="min-w-0">
                      <span className="block">{t(p.nameKey)}</span>
                      <span className="block text-[13px] font-normal text-fg-subtle">{t(p.blurbKey)}</span>
                    </span>
                  </NavLink>
                </li>
              ))}
            </ul>

            <p className="mt-6 px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-fg-faint">
              {t("nav.resources")}
            </p>
            <div className="space-y-0.5">
              <NavLink to={lp("/docs")} end className={mobileLinkClass}>
                {t("nav.allDocs")}
              </NavLink>
              <NavLink to={apiDocsHref} className={mobileLinkClass}>
                {t("nav.apiReference")}
              </NavLink>
              <NavLink to={lp("/changelog")} className={mobileLinkClass}>
                {t("nav.changelog")}
              </NavLink>
              <NavLink to={lp("/status")} className={mobileLinkClass}>
                <span className={`size-2 rounded-full ${statusDotClass(status)}`} aria-hidden />
                {t("nav.systemStatus")}
              </NavLink>
              <a href={HELP_CENTER_URL} target="_blank" rel="noreferrer noopener" className={mobileLinkClass({ isActive: false })}>
                {t("nav.helpCenter")}
                <ExternalLinkIcon className="ml-auto size-4 text-fg-faint" />
              </a>
            </div>

            <div className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-5">
              <div className="flex-1">
                <LanguageSwitcherMobileRow />
              </div>
            </div>
            <div className="flex items-center justify-between px-4 pt-2">
              <span className="text-xs font-medium uppercase tracking-wide text-fg-subtle">{t("a11y.colorTheme")}</span>
              <ColorSchemeIconButton className="border border-line" />
            </div>
          </div>

          <div className="sticky bottom-0 border-t border-line bg-surface/95 px-4 py-4 backdrop-blur">
            <div className="mx-auto max-w-xl">
              {signedOut ? (
                <div className="grid grid-cols-2 gap-2">
                  <Link to={lp("/account/login")} className="btn-secondary justify-center py-2.5">
                    {t("nav.signIn")}
                  </Link>
                  <Link to={lp("/account/api-keys")} className="btn-primary justify-center py-2.5">
                    {t("nav.getApiKeys")}
                  </Link>
                </div>
              ) : null}
              {signedIn && headerAccount ? (
                <div className="flex items-center gap-3">
                  <Link to={lp("/account")} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1 transition-colors hover:bg-subtle">
                    <HeaderSessionAvatar account={headerAccount} className="h-10 w-10" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-fg">{headerAccount.displayName}</span>
                      <span className="block truncate text-xs text-fg-subtle">{headerAccount.email}</span>
                    </span>
                    <ArrowRightIcon className="ml-auto size-4 shrink-0 text-fg-faint" />
                  </Link>
                  <button type="button" className="btn-secondary shrink-0 px-3 py-2" onClick={() => void logout()}>
                    {t("nav.signOut")}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}

/** `ColorSchemeProvider` is here so theme controls always sit under the same provider as the header (avoids context loss from layout/HMR edge cases). */
export function SiteHeader(props: SiteHeaderProps) {
  return (
    <ColorSchemeProvider>
      <SiteHeaderInner {...props} />
    </ColorSchemeProvider>
  );
}
