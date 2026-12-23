import { useState, type ReactNode } from "react";
import { Link, useLoaderData, useSearchParams } from "react-router";

import type { Route } from "./+types/changelog";
import type {
  ConsentsSource,
  ShieldSource,
  NpmChangelogResult,
  RenderedChangelogEntry,
  RenderedGithubChangelog,
} from "~/lib/changelog.server";
import { getChangelogData } from "~/lib/changelog.server";
import { formatDateMedium } from "~/lib/format-datetime";
import type { Locale } from "~/lib/i18n/locale";
import { withLocalePrefix } from "~/lib/i18n/localized-path";
import { translatePath } from "~/lib/i18n/messages";
import { useI18n } from "~/providers/i18n-provider";
import { resolveMetaLocale } from "~/lib/seo";

export async function loader(_: Route.LoaderArgs) {
  return getChangelogData();
}

export function meta({ matches, location }: Route.MetaArgs) {
  const locale = resolveMetaLocale(matches, location.pathname);
  return [
    { title: translatePath(locale, "seo.changelogTitle") },
    {
      name: "description",
      content: translatePath(locale, "seo.changelogDescription"),
    },
  ];
}

function formatDate(iso: string | null) {
  if (!iso) return null;
  return formatDateMedium(iso);
}

type Platform = "all" | "consents" | "analytics" | "shield" | "signin";
type SigninSource = "npm" | "github";

/**
 * Tab links keep the visitor's language (`/de/changelog?…`). `source` is the sub-tab: npm or
 * GitHub for Accounts, platform / Shopify app / cookie banner for Consents.
 */
function changelogHref(
  locale: Locale,
  platform: Platform,
  source?: SigninSource | ConsentsSource | ShieldSource,
) {
  const sp = new URLSearchParams();
  if (platform !== "all") sp.set("platform", platform);
  if (
    (platform === "signin" && source === "github") ||
    (platform === "consents" && source && source !== "platform") ||
    // Shield's default sub-tab depends on which source has entries, so it is always explicit.
    (platform === "shield" && source)
  ) {
    sp.set("source", source);
  }
  const qs = sp.toString();
  return withLocalePrefix(qs ? `/changelog?${qs}` : "/changelog", locale);
}

/**
 * Each product's mark, cut from its logo (Analytics shares the Consents mark, as in its logo).
 * `label` is the product name, or an i18n key for "All products", which has no mark.
 */
const PLATFORM_TABS: Array<{ platform: Platform; label: string; logo?: string }> = [
  { platform: "all", label: "changelog.allProducts" },
  { platform: "consents", label: "Intastellar Consents", logo: "/images/products/consents.svg" },
  { platform: "analytics", label: "Intastellar Analytics", logo: "/images/products/analytics.svg" },
  { platform: "shield", label: "Intastellar Shield", logo: "/images/products/shield.svg" },
  { platform: "signin", label: "Intastellar Accounts", logo: "/images/products/accounts.svg" },
];

function ProductMark({ src, className = "" }: { src: string; className?: string }) {
  return <img src={src} alt="" aria-hidden="true" className={`w-auto shrink-0 ${className}`} />;
}

function parsePlatform(raw: string | null): Platform {
  return raw === "consents" || raw === "signin" || raw === "analytics" || raw === "shield" ? raw : "all";
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Release names often repeat what the page already shows: the version ("v1.6.0 - …") or, on the
 * Analytics and Shield tabs, the product ("Intastellar Analytics: …"). Returns the title without
 * them and the version to show beside it; an empty title means the release is named only by version.
 */
function splitTitle(e: RenderedChangelogEntry, product: string): { title: string; version: string | null } {
  if (e.source === "commits") return { title: "", version: null };
  const version = e.tag.replace(/^v/i, "");
  const title = e.title
    .replace(new RegExp(`^v?${escapeRegExp(version)}\\s*[-–—:]?\\s*`, "i"), "")
    .replace(new RegExp(`^${escapeRegExp(product)}\\s*[-–—:]\\s*`, "i"), "")
    .trim();
  return { title, version };
}

function ExternalArrow() {
  return <span aria-hidden="true">↗</span>;
}

/** Second-level choice under a product tab: a small segmented control. */
function SourceTabs({ tabs }: { tabs: Array<{ href: string; active: boolean; label: string }> }) {
  const { t } = useI18n();
  return (
    <nav
      aria-label={t("changelog.sourceAria")}
      className="inline-flex flex-wrap gap-0.5 rounded-lg border border-line bg-surface-muted p-0.5"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          to={tab.href}
          aria-current={tab.active ? "page" : undefined}
          preventScrollReset
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
            tab.active ? "bg-surface text-fg shadow-sm ring-1 ring-line" : "text-fg-muted hover:text-fg"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

/** Intro sentence on the left, link to the source on the right. */
function ListIntro({ children, href, linkLabel }: { children: ReactNode; href: string; linkLabel: string }) {
  return (
    <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
      <p className="text-sm text-fg-muted">{children}</p>
      <a
        href={href}
        target="_blank"
        rel="noreferrer noopener"
        className="text-sm font-medium text-accent hover:text-accent-hover"
      >
        {linkLabel} <ExternalArrow />
      </a>
    </div>
  );
}

function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p className="mt-8 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100">
      {children}
    </p>
  );
}

function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <div className="mt-8 rounded-xl border border-dashed border-line-strong px-6 py-10 text-center text-sm text-fg-muted">
      {children}
    </div>
  );
}

/**
 * One row of the timeline: date (and version) on the left, a dot on the line, the entry on the
 * right. On small screens the date sits above the entry.
 */
function TimelineItem({
  date,
  version,
  url,
  linkLabel,
  latest,
  compact,
  children,
}: {
  date: string | null;
  version?: string | null;
  /** The entry where it was published, and that site's name. */
  url: string;
  linkLabel: string;
  latest: boolean;
  /** Less space below: for short entries such as a day of commits. */
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <li className="grid sm:grid-cols-[8.5rem_1fr] sm:gap-x-8">
      <div className="mb-2 flex items-baseline gap-x-3 sm:sticky sm:top-20 sm:mb-0 sm:flex-col sm:items-end sm:gap-1 sm:self-start sm:pt-1 sm:text-right">
        {date ? (
          <time dateTime={date} className="text-sm font-medium text-fg">
            {formatDate(date)}
          </time>
        ) : null}
        {version ? <span className="font-mono text-xs text-fg-subtle">v{version}</span> : null}
        <a
          href={url}
          target="_blank"
          rel="noreferrer noopener"
          className="text-xs text-fg-subtle hover:text-accent"
        >
          {linkLabel} <ExternalArrow />
        </a>
      </div>
      <div className={`relative min-w-0 border-l border-line pl-6 sm:pl-8 ${compact ? "pb-8" : "pb-14"}`}>
        <span
          aria-hidden="true"
          className={`absolute -left-[5px] top-2 h-[9px] w-[9px] rounded-full ring-4 ring-canvas ${
            latest ? "bg-brand" : "bg-line-strong"
          }`}
        />
        {children}
      </div>
    </li>
  );
}

function LatestBadge() {
  const { t } = useI18n();
  return (
    <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">
      {t("changelog.latest")}
    </span>
  );
}

/** Long notes start clipped with a fade, and open in place. */
function ReleaseNotes({ html, long }: { html: string; long: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const clipped = long && !open;
  return (
    <div className="mt-4">
      <div
        className={`changelog-notes ${
          clipped ? "max-h-[22rem] overflow-hidden [mask-image:linear-gradient(to_bottom,black_60%,transparent)]" : ""
        }`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {long ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium text-fg-soft shadow-xs transition-colors hover:border-line-strong hover:text-fg"
        >
          {open ? t("changelog.showLess") : t("changelog.showMore")}
          <span aria-hidden="true" className={`transition-transform ${open ? "rotate-180" : ""}`}>
            ↓
          </span>
        </button>
      ) : null}
    </div>
  );
}

function CommitList({
  commits,
  more,
}: {
  commits: NonNullable<RenderedChangelogEntry["commits"]>;
  /** Shown as a last row when the list is cut short. */
  more?: { href: string; label: string };
}) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
      {commits.map((c) => (
        <li key={c.sha} className="flex items-baseline justify-between gap-4 px-4 py-2.5">
          {/* Some commits have a paragraph as their first line. */}
          <span className="line-clamp-2 min-w-0 text-sm text-fg-soft" title={c.subject}>
            {c.subject}
          </span>
          <a
            href={c.url}
            target="_blank"
            rel="noreferrer noopener"
            className="shrink-0 font-mono text-xs text-fg-subtle hover:text-accent"
          >
            {c.sha}
          </a>
        </li>
      ))}
      {more ? (
        <li>
          <Link
            to={more.href}
            className="block px-4 py-2.5 text-sm font-medium text-accent hover:bg-surface-muted hover:text-accent-hover"
          >
            {more.label}
          </Link>
        </li>
      ) : null}
    </ul>
  );
}

/** An entry for the timeline; on "All products" it carries the product it belongs to. */
type TimelineEntry = {
  entry: RenderedChangelogEntry;
  /** Product name, used to tidy the title (see `splitTitle`). */
  product: string;
  /** Shown above the entry on "All products": product mark and name, plus the source if any. */
  chip?: { logo: string; label: string };
  /** Show only this many commits, with a link to the rest. */
  commitsMore?: { limit: number; href: string; label: string };
};

function Timeline({ items }: { items: TimelineEntry[] }) {
  const { t } = useI18n();
  return (
    <ol className="mt-10">
      {items.map(({ entry: e, product, chip, commitsMore }, i) => {
        const { title, version } = splitTitle(e, product);
        const heading = e.source === "commits" ? null : title || `v${version}`;
        return (
          <TimelineItem
            // Not the URL alone: every WordPress.org entry links to the same plugin page, and
            // duplicate keys leave the previous tab's entries behind when switching sources.
            key={`${product}|${e.source}|${e.tag}|${e.url}|${e.date ?? ""}`}
            date={e.date}
            version={title ? version : null}
            url={e.url}
            linkLabel={e.source === "wordpress" ? "WordPress.org" : "GitHub"}
            latest={i === 0}
            compact={e.source === "commits"}
          >
            {chip ? (
              <p className="mb-1.5 flex items-center gap-2 text-xs font-medium text-fg-muted">
                <ProductMark src={chip.logo} className="h-3" />
                {chip.label}
                {!heading && i === 0 ? <LatestBadge /> : null}
              </p>
            ) : null}
            {heading ? (
              <div>
                <h3 className="inline text-lg font-semibold leading-snug tracking-tight text-fg">{heading}</h3>
                {i === 0 ? (
                  <span className="ml-2.5 inline-block align-[0.15em]">
                    <LatestBadge />
                  </span>
                ) : null}
                {e.prerelease ? (
                  <span className="ml-2 inline-block rounded-full bg-subtle px-2 py-0.5 align-[0.15em] text-[11px] font-semibold text-fg-soft">
                    {t("changelog.prerelease")}
                  </span>
                ) : null}
              </div>
            ) : null}
            {e.commits ? (
              <div className={chip ? "pt-1.5" : "pt-0.5"}>
                {commitsMore && e.commits.length > commitsMore.limit ? (
                  <CommitList
                    commits={e.commits.slice(0, commitsMore.limit)}
                    more={{ href: commitsMore.href, label: commitsMore.label }}
                  />
                ) : (
                  <CommitList commits={e.commits} />
                )}
              </div>
            ) : e.renderedBody ? (
              <ReleaseNotes html={e.renderedBody} long={e.long} />
            ) : e.source === "tag" ? (
              <p className="mt-2 text-sm text-fg-subtle">{t("changelog.tagNoNotes")}</p>
            ) : null}
          </TimelineItem>
        );
      })}
    </ol>
  );
}

function GithubTimeline({
  data,
  product,
  intro,
  link,
}: {
  data: RenderedGithubChangelog;
  /** Product name for the intro line, e.g. "Intastellar Consents". */
  product: string;
  /** Replaces the "Release notes for …" sentence. */
  intro?: string;
  /** Where the source lives, if not on GitHub. */
  link?: { href: string; label: string };
}) {
  const { t } = useI18n();
  const { entries, repo, error } = data;
  return (
    <>
      <ListIntro
        href={link?.href ?? `https://github.com/${repo}`}
        linkLabel={link?.label ?? t("changelog.viewOnGitHub")}
      >
        {intro ?? t("changelog.releaseNotesFor", { product })}
      </ListIntro>
      {error && entries.length === 0 ? <ErrorNote>{error}</ErrorNote> : null}
      {entries.length === 0 && !error ? <EmptyNote>{t("changelog.empty")}</EmptyNote> : null}
      <Timeline items={entries.map((entry) => ({ entry, product }))} />
    </>
  );
}

/** Commits per month the "All products" view shows before linking to the Shopify app tab. */
const SHOPIFY_COMMITS_IN_ALL = 3;

/**
 * The Shopify app commits most days; on "All products" its days are merged into one entry per
 * month so releases aren't buried. Each month is dated by its newest commit.
 */
function byMonth(result: RenderedGithubChangelog): RenderedChangelogEntry[] {
  const months = new Map<string, RenderedChangelogEntry>();
  for (const e of result.entries) {
    const month = (e.date ?? "").slice(0, 7);
    const seen = months.get(month);
    if (seen) seen.commits = [...(seen.commits ?? []), ...(e.commits ?? [])];
    else months.set(month, { ...e, tag: `commits-${month}`, url: `https://github.com/${result.repo}/commits` });
  }
  return [...months.values()];
}

/**
 * Every product's GitHub entries in one timeline, newest first. Accounts uses its GitHub
 * releases, not npm, whose patch versions would crowd out everything else.
 */
function AllProductsTimeline({ data }: { data: ReturnType<typeof useLoaderData<typeof loader>> }) {
  const { t, locale } = useI18n();
  const logo = (p: Platform) => PLATFORM_TABS.find((tab) => tab.platform === p)!.logo!;
  const sources: Array<{ result: RenderedGithubChangelog; product: string; platform: Platform; source?: string }> = [
    { result: data.consents, product: "Intastellar Consents", platform: "consents", source: t("changelog.tabPlatform") },
    { result: data.consentsShopify, product: "Intastellar Consents", platform: "consents", source: t("changelog.tabShopify") },
    { result: data.consentsBanner, product: "Intastellar Consents", platform: "consents", source: t("changelog.tabBanner") },
    { result: data.consentsWordpress, product: "Intastellar Consents", platform: "consents", source: t("changelog.tabWordpress") },
    { result: data.analytics, product: "Intastellar Analytics", platform: "analytics" },
    { result: data.shield, product: "Intastellar Shield", platform: "shield" },
    { result: data.shieldWordpress, product: "Intastellar Shield", platform: "shield", source: t("changelog.tabWordpress") },
    { result: data.signinGithub, product: "Intastellar Accounts", platform: "signin" },
  ];
  const shopifyHref = changelogHref(locale, "consents", "shopify");
  const items: TimelineEntry[] = sources
    .flatMap(({ result, product, platform, source }) =>
      // Undated entries (old plugin versions, bare tags) have no place on a merged timeline.
      (result === data.consentsShopify ? byMonth(result) : result.entries.filter((e) => e.date)).map((entry) => ({
        entry,
        product,
        chip: { logo: logo(platform), label: source ? `${product} · ${source}` : product },
        ...(entry.commits && {
          commitsMore: {
            limit: SHOPIFY_COMMITS_IN_ALL,
            href: shopifyHref,
            label: t("changelog.allCommitsMore", { count: entry.commits.length - SHOPIFY_COMMITS_IN_ALL }),
          },
        }),
      })),
    )
    .sort((a, b) => (b.entry.date ?? "").localeCompare(a.entry.date ?? ""));
  const error = sources.find((s) => s.result.error)?.result.error;
  return (
    <>
      <p className="mt-6 text-sm text-fg-muted">{t("changelog.allIntro")}</p>
      {items.length === 0 ? (
        error ? <ErrorNote>{error}</ErrorNote> : <EmptyNote>{t("changelog.empty")}</EmptyNote>
      ) : null}
      <Timeline items={items} />
      {items.length ? (
        <p className="text-sm text-fg-subtle">
          {t("changelog.allNpmBefore")}
          <Link to={changelogHref(locale, "signin")} className="font-medium text-accent hover:text-accent-hover">
            {t("changelog.allNpmLink")}
          </Link>
          {t("changelog.allNpmAfter")}
        </p>
      ) : null}
    </>
  );
}

function NpmList({ data }: { data: NpmChangelogResult }) {
  const { t } = useI18n();
  const { entries, packageName, error } = data;
  const npmWeb = `https://www.npmjs.com/package/${encodeURIComponent(packageName)}`;
  return (
    <>
      <ListIntro href={npmWeb} linkLabel="npm">
        {t("changelog.npmIntroBefore")}
        <code className="rounded bg-subtle px-1.5 py-0.5 font-mono text-[0.85em] text-fg-soft">{packageName}</code>
        {t("changelog.npmIntroAfter")}
      </ListIntro>
      {error && entries.length === 0 ? <ErrorNote>{error}</ErrorNote> : null}
      {entries.length === 0 && !error ? <EmptyNote>{t("changelog.npmEmpty")}</EmptyNote> : null}
      {entries.length ? (
        <ul className="mt-8 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {entries.map((e, i) => (
            <li key={e.version}>
              <a
                href={e.url}
                target="_blank"
                rel="noreferrer noopener"
                className="flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-surface-muted"
              >
                <span className="flex items-center gap-3">
                  <span className="font-mono text-sm font-medium text-fg">v{e.version}</span>
                  {i === 0 ? <LatestBadge /> : null}
                </span>
                <span className="text-sm text-fg-subtle">{formatDate(e.date) ?? "—"}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

/** Analytics and Shield ship in the Consents repo: until they have tagged releases, point there. */
function SharedRepoEmpty({ product }: { product: "analytics" | "shield" }) {
  const { t, locale } = useI18n();
  return (
    <EmptyNote>
      {t(`changelog.${product}EmptyBefore`)}
      <Link to={changelogHref(locale, "consents")} className="font-medium text-accent hover:text-accent-hover">
        {t(`changelog.${product}EmptyLink`)}
      </Link>
      {t(`changelog.${product}EmptyAfter`)}
    </EmptyNote>
  );
}

export default function ChangelogPage() {
  const { t, locale } = useI18n();
  const loaderData = useLoaderData<typeof loader>();
  const {
    consents,
    consentsShopify,
    consentsBanner,
    consentsWordpress,
    shieldWordpress,
    signinGithub,
    analytics,
    analyticsInConsentsRepo,
    shield,
    shieldInConsentsRepo,
    signinNpm,
  } = loaderData;
  const [searchParams] = useSearchParams();
  const platform = parsePlatform(searchParams.get("platform"));
  const rawSource = searchParams.get("source");
  const signinSource: SigninSource = rawSource === "github" ? "github" : "npm";
  const consentsSource: ConsentsSource =
    rawSource === "shopify" || rawSource === "banner" || rawSource === "wordpress" ? rawSource : "platform";
  /** Shield opens on whichever source has entries; today that is its WordPress plugin. */
  const shieldSource: ShieldSource =
    rawSource === "platform" || rawSource === "wordpress"
      ? rawSource
      : shield.entries.length === 0 && shieldWordpress.entries.length > 0
        ? "wordpress"
        : "platform";
  const wordpressLink = (slug: string) => ({
    href: `https://wordpress.org/plugins/${slug}/`,
    label: t("changelog.viewOnWordpress"),
  });
  const activeTab = PLATFORM_TABS.find((tab) => tab.platform === platform)!;

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
          {t("changelog.title")}
        </h1>
        <p className="mt-3 max-w-xl text-base text-fg-muted">{t("changelog.lead")}</p>
      </header>

      <nav
        aria-label={t("changelog.chooseProduct")}
        className="mt-10 flex gap-6 overflow-x-auto border-b border-line"
      >
        {PLATFORM_TABS.map((tab) => {
          const active = platform === tab.platform;
          return (
            <Link
              key={tab.platform}
              to={changelogHref(
                locale,
                tab.platform,
                tab.platform === "signin" && active ? signinSource : undefined,
              )}
              aria-current={active ? "page" : undefined}
              preventScrollReset
              className={`group -mb-px flex items-center gap-2 whitespace-nowrap border-b-2 pb-3 pt-1 text-sm font-medium transition-colors ${
                active
                  ? "border-brand text-fg"
                  : "border-transparent text-fg-muted hover:border-line-strong hover:text-fg"
              }`}
            >
              {tab.logo ? (
                <ProductMark
                  src={tab.logo}
                  className={`h-3.5 transition-[filter,opacity] ${active ? "" : "opacity-70 grayscale group-hover:opacity-100 group-hover:grayscale-0"}`}
                />
              ) : null}
              {tab.logo ? tab.label : t(tab.label)}
            </Link>
          );
        })}
      </nav>

      <section className="mt-8" aria-label={activeTab.logo ? activeTab.label : t(activeTab.label)}>
        {platform === "all" ? (
          <AllProductsTimeline data={loaderData} />
        ) : platform === "consents" ? (
          <>
            <SourceTabs
              tabs={[
                { href: changelogHref(locale, "consents"), active: consentsSource === "platform", label: t("changelog.tabPlatform") },
                { href: changelogHref(locale, "consents", "shopify"), active: consentsSource === "shopify", label: t("changelog.tabShopify") },
                { href: changelogHref(locale, "consents", "banner"), active: consentsSource === "banner", label: t("changelog.tabBanner") },
                { href: changelogHref(locale, "consents", "wordpress"), active: consentsSource === "wordpress", label: t("changelog.tabWordpress") },
              ]}
            />
            {consentsSource === "shopify" ? (
              <GithubTimeline
                data={consentsShopify}
                product="Intastellar Consents for Shopify"
                intro={t("changelog.shopifyIntro")}
              />
            ) : consentsSource === "wordpress" ? (
              <GithubTimeline
                data={consentsWordpress}
                product="Intastellar Consents"
                intro={t("changelog.wordpressIntro", { product: "Intastellar Consents" })}
                link={wordpressLink(consentsWordpress.repo)}
              />
            ) : consentsSource === "banner" ? (
              <GithubTimeline data={consentsBanner} product={`Intastellar Consents – ${t("changelog.tabBanner")}`} />
            ) : (
              <GithubTimeline data={consents} product="Intastellar Consents" />
            )}
          </>
        ) : platform === "analytics" ? (
          analyticsInConsentsRepo && analytics.entries.length === 0 ? (
            <SharedRepoEmpty product="analytics" />
          ) : (
            <GithubTimeline data={analytics} product="Intastellar Analytics" />
          )
        ) : platform === "shield" ? (
          <>
            <SourceTabs
              tabs={[
                { href: changelogHref(locale, "shield", "platform"), active: shieldSource === "platform", label: t("changelog.tabPlatform") },
                { href: changelogHref(locale, "shield", "wordpress"), active: shieldSource === "wordpress", label: t("changelog.tabWordpress") },
              ]}
            />
            {shieldSource === "wordpress" ? (
              <GithubTimeline
                data={shieldWordpress}
                product="Intastellar Shield"
                intro={t("changelog.wordpressIntro", { product: "Intastellar Shield" })}
                link={wordpressLink(shieldWordpress.repo)}
              />
            ) : shieldInConsentsRepo && shield.entries.length === 0 ? (
              <SharedRepoEmpty product="shield" />
            ) : (
              <GithubTimeline data={shield} product="Intastellar Shield" />
            )}
          </>
        ) : (
          <>
            <SourceTabs
              tabs={[
                { href: changelogHref(locale, "signin", "npm"), active: signinSource === "npm", label: t("changelog.tabNpm") },
                { href: changelogHref(locale, "signin", "github"), active: signinSource === "github", label: t("changelog.tabGithub") },
              ]}
            />
            {signinSource === "npm" ? (
              <NpmList data={signinNpm} />
            ) : (
              <GithubTimeline data={signinGithub} product="Intastellar Accounts" />
            )}
          </>
        )}
      </section>
    </div>
  );
}
