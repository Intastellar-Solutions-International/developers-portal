import { Link, useLoaderData, useSearchParams } from "react-router";

import type { Route } from "./+types/changelog";
import type {
  ChangelogEntry,
  ConsentsSource,
  GithubChangelogResult,
  NpmChangelogEntry,
  NpmChangelogResult,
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

type Platform = "consents" | "analytics" | "shield" | "signin";
type SigninSource = "npm" | "github";

/**
 * Tab links keep the visitor's language (`/de/changelog?…`). `source` is the sub-tab: npm or
 * GitHub for Accounts, platform / Shopify app / cookie banner for Consents.
 */
function changelogHref(locale: Locale, platform: Platform, source?: SigninSource | ConsentsSource) {
  const sp = new URLSearchParams();
  if (platform !== "consents") sp.set("platform", platform);
  if (
    (platform === "signin" && source === "github") ||
    (platform === "consents" && (source === "shopify" || source === "banner"))
  ) {
    sp.set("source", source);
  }
  const qs = sp.toString();
  return withLocalePrefix(qs ? `/changelog?${qs}` : "/changelog", locale);
}

function tabClass(active: boolean) {
  return active
    ? "btn-inverse  shadow-sm"
    : "text-fg-muted hover:bg-subtle hover:text-fg";
}

function GithubEntryList({
  data,
  product,
  intro,
}: {
  data: GithubChangelogResult;
  /** Product name for the intro line, e.g. "Intastellar Consents". */
  product: string;
  /** Replaces the "Release notes for …" sentence. */
  intro?: string;
}) {
  const { t } = useI18n();
  const { entries, repo, error } = data;
  return (
    <>
      <p className="mt-2 text-sm text-fg-muted">
        {intro ?? t("changelog.releaseNotesFor", { product })}{" "}
        <a
          href={`https://github.com/${repo}`}
          className="text-accent hover:text-accent-hover"
          target="_blank"
          rel="noreferrer noopener"
        >
          {t("changelog.viewOnGitHub")} ↗
        </a>
      </p>
      {error && entries.length === 0 ? (
        <p className="mt-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100">
          {error}
        </p>
      ) : null}
      <ol className="mt-10 space-y-10">
        {entries.map((e) => (
          <GithubEntry key={e.tag} e={e} />
        ))}
      </ol>
      {entries.length === 0 && !error ? (
        <p className="mt-8 text-sm text-fg-muted">
          {t("changelog.empty")}
        </p>
      ) : null}
    </>
  );
}

function GithubEntry({ e }: { e: ChangelogEntry & { renderedBody?: string } }) {
  const { t } = useI18n();
  return (
    <li className="border-b border-line pb-10">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <a
          href={e.url}
          target="_blank"
          rel="noreferrer noopener"
          className="text-lg font-semibold text-accent hover:text-accent-hover"
        >
          {/* A day of commits has no name of its own: its date is the heading. */}
          {e.source === "commits" ? formatDate(e.date) : e.title}
        </a>
        <span className="text-sm text-fg-subtle">
          {e.source === "commits" ? null : formatDate(e.date) ?? e.tag}
          {e.prerelease ? (
            <span className="ml-2 rounded bg-subtle px-2 py-0.5 text-xs font-medium text-fg-soft">
              {t("changelog.prerelease")}
            </span>
          ) : null}
          {e.source === "tag" ? (
            <span className="ml-2 text-xs">{t("changelog.tagOnly")}</span>
          ) : null}
        </span>
      </div>
      {e.renderedBody ? (
        <div
          className="docs-prose prose prose-sm mt-4 max-w-none"
          dangerouslySetInnerHTML={{ __html: e.renderedBody }}
        />
      ) : e.source === "tag" ? (
        <p className="mt-2 text-sm text-fg-subtle">
          {t("changelog.tagNoNotes")}
        </p>
      ) : null}
    </li>
  );
}

function NpmEntryList({ data }: { data: NpmChangelogResult }) {
  const { t } = useI18n();
  const { entries, packageName, error } = data;
  const npmWeb = `https://www.npmjs.com/package/${encodeURIComponent(packageName)}`;
  return (
    <>
      <p className="mt-2 text-sm text-fg-muted">
        {t("changelog.npmIntroBefore")}
        <a
          href={npmWeb}
          className="text-accent hover:text-accent-hover"
          target="_blank"
          rel="noreferrer noopener"
        >
          {packageName}
        </a>
        {t("changelog.npmIntroAfter")}
      </p>
      {error && entries.length === 0 ? (
        <p className="mt-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100">
          {error}
        </p>
      ) : null}
      <ol className="mt-10 space-y-8">
        {entries.map((e: NpmChangelogEntry) => (
          <li
            key={e.version}
            className="border-b border-line pb-8"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <a
                href={e.url}
                target="_blank"
                rel="noreferrer noopener"
                className="text-lg font-semibold text-accent hover:text-accent-hover"
              >
                v{e.version}
              </a>
              <span className="text-sm text-fg-subtle">
                {formatDate(e.date) ?? "—"}
              </span>
            </div>
          </li>
        ))}
      </ol>
      {entries.length === 0 && !error ? (
        <p className="mt-8 text-sm text-fg-muted">
          {t("changelog.npmEmpty")}
        </p>
      ) : null}
    </>
  );
}

/** Analytics and Shield ship in the Consents repo: until they have tagged releases, point there. */
function SharedRepoEmpty({ product }: { product: "analytics" | "shield" }) {
  const { t, locale } = useI18n();
  return (
    <p className="mt-2 text-sm text-fg-muted">
      {t(`changelog.${product}EmptyBefore`)}
      <Link to={changelogHref(locale, "consents")} className="text-accent hover:text-accent-hover">
        {t(`changelog.${product}EmptyLink`)}
      </Link>
      {t(`changelog.${product}EmptyAfter`)}
    </p>
  );
}

const PLATFORM_TABS: Array<{ platform: Platform; label: string }> = [
  { platform: "consents", label: "Intastellar Consents" },
  { platform: "analytics", label: "Intastellar Analytics" },
  { platform: "shield", label: "Intastellar Shield" },
  { platform: "signin", label: "Intastellar Accounts" },
];

function parsePlatform(raw: string | null): Platform {
  return raw === "signin" || raw === "analytics" || raw === "shield" ? raw : "consents";
}

export default function ChangelogPage() {
  const { t, locale } = useI18n();
  const {
    consents,
    consentsShopify,
    consentsBanner,
    signinGithub,
    analytics,
    analyticsInConsentsRepo,
    shield,
    shieldInConsentsRepo,
    signinNpm,
  } = useLoaderData<typeof loader>();
  const [searchParams] = useSearchParams();
  const platform = parsePlatform(searchParams.get("platform"));
  const rawSource = searchParams.get("source");
  const signinSource: SigninSource = rawSource === "github" ? "github" : "npm";
  const consentsSource: ConsentsSource =
    rawSource === "shopify" || rawSource === "banner" ? rawSource : "platform";

  const subTabs = (
    tabs: Array<{ href: string; active: boolean; label: string }>,
  ) => (
    <div
      className="mt-6 flex flex-wrap gap-2 rounded-xl border border-line bg-surface-muted p-1"
      aria-label={t("changelog.sourceAria")}
    >
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          to={tab.href}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${tabClass(tab.active)}`}
        >
          {tab.label}
        </Link>
      ))}
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
        {t("changelog.title")}
      </h1>
      <p className="mt-2 text-sm text-fg-muted">{t("changelog.lead")}</p>

      <div
        className="mt-8 flex flex-wrap gap-2 rounded-xl border border-line bg-surface-muted p-1"
        aria-label={t("changelog.chooseProduct")}
      >
        {PLATFORM_TABS.map((tab) => (
          <Link
            key={tab.platform}
            to={changelogHref(
              locale,
              tab.platform,
              tab.platform === "signin" && platform === "signin" ? signinSource : undefined,
            )}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${tabClass(platform === tab.platform)}`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {platform === "consents" ? (
        <section className="mt-10" aria-labelledby="consents-heading">
          <h2 id="consents-heading" className="text-lg font-semibold text-fg">
            Intastellar Consents
          </h2>
          {subTabs([
            { href: changelogHref(locale, "consents"), active: consentsSource === "platform", label: t("changelog.tabPlatform") },
            { href: changelogHref(locale, "consents", "shopify"), active: consentsSource === "shopify", label: t("changelog.tabShopify") },
            { href: changelogHref(locale, "consents", "banner"), active: consentsSource === "banner", label: t("changelog.tabBanner") },
          ])}
          <div className="mt-8">
            {consentsSource === "shopify" ? (
              <GithubEntryList
                data={consentsShopify}
                product="Intastellar Consents for Shopify"
                intro={t("changelog.shopifyIntro")}
              />
            ) : consentsSource === "banner" ? (
              <GithubEntryList
                data={consentsBanner}
                product={`Intastellar Consents – ${t("changelog.tabBanner")}`}
              />
            ) : (
              <GithubEntryList data={consents} product="Intastellar Consents" />
            )}
          </div>
        </section>
      ) : platform === "analytics" ? (
        <section className="mt-10" aria-labelledby="analytics-heading">
          <h2 id="analytics-heading" className="text-lg font-semibold text-fg">
            Intastellar Analytics
          </h2>
          {analyticsInConsentsRepo && analytics.entries.length === 0 ? (
            <SharedRepoEmpty product="analytics" />
          ) : (
            <GithubEntryList data={analytics} product="Intastellar Analytics" />
          )}
        </section>
      ) : platform === "shield" ? (
        <section className="mt-10" aria-labelledby="shield-heading">
          <h2 id="shield-heading" className="text-lg font-semibold text-fg">
            Intastellar Shield
          </h2>
          {shieldInConsentsRepo && shield.entries.length === 0 ? (
            <SharedRepoEmpty product="shield" />
          ) : (
            <GithubEntryList data={shield} product="Intastellar Shield" />
          )}
        </section>
      ) : (
        <section className="mt-10" aria-labelledby="signin-heading">
          <h2 id="signin-heading" className="text-lg font-semibold text-fg">
            Intastellar Accounts
          </h2>
          <p className="mt-1 text-sm text-fg-muted">
            {t("changelog.accountsIntroBefore")}
            <strong className="font-medium text-fg-soft">{signinNpm.packageName}</strong>
            {t("changelog.accountsIntroAfter")}
          </p>

          {subTabs([
            { href: changelogHref(locale, "signin", "npm"), active: signinSource === "npm", label: t("changelog.tabNpm") },
            { href: changelogHref(locale, "signin", "github"), active: signinSource === "github", label: t("changelog.tabGithub") },
          ])}

          <div className="mt-8">
            {signinSource === "npm" ? (
              <NpmEntryList data={signinNpm} />
            ) : (
              <GithubEntryList data={signinGithub} product="Intastellar Accounts" />
            )}
          </div>
        </section>
      )}
    </div>
  );
}
