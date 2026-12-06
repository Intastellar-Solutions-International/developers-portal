import { Link, useLoaderData, useSearchParams } from "react-router";

import type { Route } from "./+types/changelog";
import type {
  ChangelogEntry,
  GithubChangelogResult,
  NpmChangelogEntry,
  NpmChangelogResult,
} from "~/lib/changelog.server";
import {
  fetchGithubChangelog,
  fetchNpmPackageVersions,
  markdownToHtml,
} from "~/lib/changelog.server";
import { formatDateMedium } from "~/lib/format-datetime";
import { translatePath } from "~/lib/i18n/messages";
import { resolveMetaLocale } from "~/lib/seo";

const DEFAULT_CONSENTS_REPO = "felixaschultz/intastellar-cookie-solutions";
const DEFAULT_SIGNIN_REPO = "Intastellar-Solutions-International/intastellar-signin";
const SIGNIN_NPM_PACKAGE = "@intastellar/signin-sdk-react";

export async function loader(_: Route.LoaderArgs) {
  const consentsRepo = (
    process.env.CHANGELOG_GITHUB_REPO ?? DEFAULT_CONSENTS_REPO
  ).trim();
  const signinRepo = (
    process.env.SIGNIN_CHANGELOG_GITHUB_REPO ?? DEFAULT_SIGNIN_REPO
  ).trim();
  const signinNpmPackage = (
    process.env.SIGNIN_NPM_PACKAGE ?? SIGNIN_NPM_PACKAGE
  ).trim();
  const analyticsRepo = (process.env.ANALYTICS_CHANGELOG_GITHUB_REPO ?? "").trim();

  const [consentsRaw, signinGithubRaw, analyticsRaw, signinNpm] = await Promise.all([
    fetchGithubChangelog(consentsRepo),
    fetchGithubChangelog(signinRepo),
    analyticsRepo ? fetchGithubChangelog(analyticsRepo) : Promise.resolve<GithubChangelogResult>({ entries: [], repo: "", error: null }),
    fetchNpmPackageVersions(signinNpmPackage),
  ]);

  const renderEntries = async (result: GithubChangelogResult) => ({
    ...result,
    entries: await Promise.all(
      result.entries.map(async (e) => ({
        ...e,
        renderedBody: e.body ? await markdownToHtml(e.body) : "",
      })),
    ),
  });

  const [consents, signinGithub, analytics] = await Promise.all([
    renderEntries(consentsRaw),
    renderEntries(signinGithubRaw),
    renderEntries(analyticsRaw),
  ]);

  return {
    consents,
    signinGithub,
    analytics,
    analyticsRepoConfigured: Boolean(analyticsRepo),
    signinNpm,
  };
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

function changelogHref(platform: Platform, signinSource?: SigninSource) {
  if (platform === "consents") return "/changelog";
  const sp = new URLSearchParams();
  sp.set("platform", platform);
  if (platform === "signin" && signinSource === "github") sp.set("source", "github");
  return `/changelog?${sp.toString()}`;
}

function tabClass(active: boolean) {
  return active
    ? "btn-inverse  shadow-sm"
    : "text-fg-muted hover:bg-subtle hover:text-fg";
}

function GithubEntryList({
  data,
  emptyHint,
}: {
  data: GithubChangelogResult;
  emptyHint: string;
}) {
  const { entries, repo, error } = data;
  return (
    <>
      <p className="mt-2 text-sm text-fg-muted">
        Repository{" "}
        <a
          href={`https://github.com/${repo}`}
          className="text-accent hover:text-accent-hover"
          target="_blank"
          rel="noreferrer noopener"
        >
          {repo}
        </a>
        .{" "}
        <strong className="font-medium text-fg-soft">
          Releases
        </strong>{" "}
        are listed when available; otherwise{" "}
        <strong className="font-medium text-fg-soft">
          tags
        </strong>{" "}
        appear without notes.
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
          {emptyHint}
        </p>
      ) : null}
    </>
  );
}

function GithubEntry({ e }: { e: ChangelogEntry & { renderedBody?: string } }) {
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
              Pre-release
            </span>
          ) : null}
          {e.source === "tag" ? (
            <span className="ml-2 text-xs">(tag only)</span>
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
          No GitHub release notes for this tag—open the link to compare on
          GitHub.
        </p>
      ) : null}
    </li>
  );
}

function NpmEntryList({ data }: { data: NpmChangelogResult }) {
  const { entries, packageName, error } = data;
  const npmWeb = `https://www.npmjs.com/package/${encodeURIComponent(packageName)}`;
  return (
    <>
      <p className="mt-2 text-sm text-fg-muted">
        Publish history from the npm registry for{" "}
        <a
          href={npmWeb}
          className="text-accent hover:text-accent-hover"
          target="_blank"
          rel="noreferrer noopener"
        >
          {packageName}
        </a>
        . Dates reflect package publish time; detailed notes may appear on the
        GitHub tab when maintainers write releases.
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
          No versions returned from the registry.
        </p>
      ) : null}
    </>
  );
}

export default function ChangelogPage() {
  const { consents, signinGithub, analytics, analyticsRepoConfigured, signinNpm } = useLoaderData<typeof loader>();
  const [searchParams] = useSearchParams();
  const rawPlatform = searchParams.get("platform");
  const platform: Platform =
    rawPlatform === "signin" ? "signin" : rawPlatform === "analytics" ? "analytics" : "consents";
  const signinSource: SigninSource =
    searchParams.get("source") === "github" ? "github" : "npm";

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
        Changelog
      </h1>
      <p className="mt-2 text-sm text-fg-muted">
        Product version history on inta.dev. Choose a platform below.
      </p>

      <div
        className="mt-8 flex flex-wrap gap-2 rounded-xl border border-line bg-surface-muted p-1"
        aria-label="Choose product"
      >
        <Link
          to={changelogHref("consents")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${tabClass(platform === "consents")}`}
        >
          Intastellar Consents
        </Link>
        <Link
          to={changelogHref("analytics")}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${tabClass(platform === "analytics")}`}
        >
          Intastellar Analytics
        </Link>
        <Link
          to={changelogHref(
            "signin",
            platform === "signin" ? signinSource : "npm",
          )}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${tabClass(platform === "signin")}`}
        >
          Intastellar Sign-In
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
            emptyHint="No releases or tags returned for this repository."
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
          {analyticsRepoConfigured ? (
            <GithubEntryList
              data={analytics}
              emptyHint="No releases or tags returned for this repository."
            />
          ) : (
            <p className="mt-4 text-sm text-fg-muted">
              GitHub release notes for Intastellar Analytics are not yet configured.
              Set the <code className="rounded bg-subtle px-1">ANALYTICS_CHANGELOG_GITHUB_REPO</code> environment variable to enable this tab.
            </p>
          )}
        </section>
      ) : (
        <section className="mt-10" aria-labelledby="signin-heading">
          <h2
            id="signin-heading"
            className="text-lg font-semibold text-fg"
          >
            Intastellar Sign-In
          </h2>
          <p className="mt-1 text-sm text-fg-muted">
            The web SDK is published as{" "}
            <strong className="font-medium text-fg-soft">
              {signinNpm.packageName}
            </strong>
            ; the source repo is{" "}
            <strong className="font-medium text-fg-soft">
              {signinGithub.repo}
            </strong>
            .
          </p>

          <div
            className="mt-6 flex flex-wrap gap-2 rounded-xl border border-line bg-surface-muted p-1"
            aria-label="Sign-In: npm or GitHub"
          >
            <Link
              to={changelogHref("signin", "npm")}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${tabClass(signinSource === "npm")}`}
            >
              npm package
            </Link>
            <Link
              to={changelogHref("signin", "github")}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${tabClass(signinSource === "github")}`}
            >
              GitHub releases
            </Link>
          </div>

          <div className="mt-8">
            {signinSource === "npm" ? (
              <NpmEntryList data={signinNpm} />
            ) : (
              <GithubEntryList
                data={signinGithub}
                emptyHint="No releases or tags returned for this repository."
              />
            )}
          </div>
        </section>
      )}
    </div>
  );
}
