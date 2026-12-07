import { Link, useLoaderData, useSearchParams } from "react-router";

import type { Route } from "./+types/changelog";
import type {
  ChangelogEntry,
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

type Platform = "consents" | "signin" | "analytics";
type SigninSource = "npm" | "github";

/** Tab links keep the visitor's language (`/de/changelog?…`). */
function changelogHref(locale: Locale, platform: Platform, signinSource?: SigninSource) {
  if (platform === "consents") return withLocalePrefix("/changelog", locale);
  const sp = new URLSearchParams();
  sp.set("platform", platform);
  if (platform === "signin" && signinSource === "github") sp.set("source", "github");
  return withLocalePrefix(`/changelog?${sp.toString()}`, locale);
}

function tabClass(active: boolean) {
  return active
    ? "btn-inverse  shadow-sm"
    : "text-fg-muted hover:bg-subtle hover:text-fg";
}

function GithubEntryList({
  data,
  product,
}: {
  data: GithubChangelogResult;
  /** Product name for the intro line, e.g. "Intastellar Consents". */
  product: string;
}) {
  const { t } = useI18n();
  const { entries, repo, error } = data;
  return (
    <>
      <p className="mt-2 text-sm text-fg-muted">
        {t("changelog.releaseNotesFor", { product })}{" "}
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
          {e.title}
        </a>
        <span className="text-sm text-fg-subtle">
          {formatDate(e.date) ?? e.tag}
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

export default function ChangelogPage() {
  const { t, locale } = useI18n();
  const { consents, signinGithub, analytics, analyticsInConsentsRepo, signinNpm } = useLoaderData<typeof loader>();
  const [searchParams] = useSearchParams();
  const rawPlatform = searchParams.get("platform");
  const platform: Platform =
    rawPlatform === "signin" ? "signin" : rawPlatform === "analytics" ? "analytics" : "consents";
  const signinSource: SigninSource =
    searchParams.get("source") === "github" ? "github" : "npm";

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
        <Link
          to={changelogHref(locale, "consents")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${tabClass(platform === "consents")}`}
        >
          Intastellar Consents
        </Link>
        <Link
          to={changelogHref(locale, "analytics")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${tabClass(platform === "analytics")}`}
        >
          Intastellar Analytics
        </Link>
        <Link
          to={changelogHref(
            locale,
            "signin",
            platform === "signin" ? signinSource : "npm",
          )}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${tabClass(platform === "signin")}`}
        >
          Intastellar Accounts
        </Link>
      </div>

      {platform === "consents" ? (
        <section className="mt-10" aria-labelledby="consents-heading">
          <h2
            id="consents-heading"
            className="text-lg font-semibold text-fg"
          >
            Intastellar Consents
          </h2>
          <GithubEntryList
            data={consents}
            product="Intastellar Consents"
          />
        </section>
      ) : platform === "analytics" ? (
        <section className="mt-10" aria-labelledby="analytics-heading">
          <h2
            id="analytics-heading"
            className="text-lg font-semibold text-fg"
          >
            Intastellar Analytics
          </h2>
          {analyticsInConsentsRepo && analytics.entries.length === 0 ? (
            <p className="mt-2 text-sm text-fg-muted">
              {t("changelog.analyticsEmptyBefore")}
              <Link to={changelogHref(locale, "consents")} className="text-accent hover:text-accent-hover">
                {t("changelog.analyticsEmptyLink")}
              </Link>
              {t("changelog.analyticsEmptyAfter")}
            </p>
          ) : (
            <GithubEntryList
              data={analytics}
              product="Intastellar Analytics"
            />
          )}
        </section>
      ) : (
        <section className="mt-10" aria-labelledby="signin-heading">
          <h2
            id="signin-heading"
            className="text-lg font-semibold text-fg"
          >
            Intastellar Accounts
          </h2>
          <p className="mt-1 text-sm text-fg-muted">
            {t("changelog.accountsIntroBefore")}
            <strong className="font-medium text-fg-soft">
              {signinNpm.packageName}
            </strong>
            {t("changelog.accountsIntroAfter")}
          </p>

          <div
            className="mt-6 flex flex-wrap gap-2 rounded-xl border border-line bg-surface-muted p-1"
            aria-label={t("changelog.sourceAria")}
          >
            <Link
              to={changelogHref(locale, "signin", "npm")}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${tabClass(signinSource === "npm")}`}
            >
              {t("changelog.tabNpm")}
            </Link>
            <Link
              to={changelogHref(locale, "signin", "github")}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${tabClass(signinSource === "github")}`}
            >
              {t("changelog.tabGithub")}
            </Link>
          </div>

          <div className="mt-8">
            {signinSource === "npm" ? (
              <NpmEntryList data={signinNpm} />
            ) : (
              <GithubEntryList
                data={signinGithub}
                product="Intastellar Accounts"
              />
            )}
          </div>
        </section>
      )}
    </div>
  );
}
