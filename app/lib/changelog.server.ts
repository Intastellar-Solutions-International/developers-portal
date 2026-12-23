import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import { toHtml } from "hast-util-to-html";

/** Converts GitHub release markdown to safe HTML for dangerouslySetInnerHTML. */
export async function markdownToHtml(markdown: string): Promise<string> {
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype, { allowDangerousHtml: true });
  const mdast = processor.parse(markdown);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hast = await processor.run(mdast);
  return toHtml(hast as Parameters<typeof toHtml>[0], { allowDangerousHtml: true });
}

/**
 * GitHub releases / tags, or one day of commits for repos that ship without releases
 * (the Shopify app). A `commits` entry's title is its commit subjects joined; pages show its date instead.
 */
export type ChangelogEntry = {
  tag: string;
  title: string;
  body: string;
  date: string | null;
  url: string;
  prerelease: boolean;
  source: "release" | "tag" | "commits" | "wordpress";
  /** Only on `commits` entries: that day's commits, newest first. */
  commits?: ChangelogCommit[];
};

export type ChangelogCommit = { subject: string; sha: string; url: string };

/** npm publish history for @scope/pkg. */
export type NpmChangelogEntry = {
  version: string;
  date: string | null;
  url: string;
};

export type GithubChangelogResult = {
  entries: ChangelogEntry[];
  repo: string;
  error: string | null;
};

export type NpmChangelogResult = {
  entries: NpmChangelogEntry[];
  packageName: string;
  error: string | null;
};

function parseRepo(repo: string): { owner: string; name: string } | null {
  const parts = repo.split("/").filter(Boolean);
  const owner = parts[0];
  const name = parts[1];
  if (!owner || !name) return null;
  return { owner, name };
}

/**
 * Upstream calls must never hang a navigation: abort slow GitHub / npm responses and let the
 * page render its error state instead.
 */
const FETCH_TIMEOUT_MS = 5000;

function githubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

/**
 * Fetches GitHub releases, falling back to tags if no releases exist.
 */
export async function fetchGithubChangelog(
  repoFull: string,
): Promise<GithubChangelogResult> {
  const parsed = parseRepo(repoFull);
  if (!parsed) {
    return {
      entries: [],
      repo: repoFull,
      error: "Invalid repo (expected owner/name).",
    };
  }
  const { owner, name } = parsed;
  const base = `https://api.github.com/repos/${owner}/${name}`;
  const entries: ChangelogEntry[] = [];
  let fetchError: string | null = null;
  const headers = githubHeaders();

  try {
    const relRes = await fetch(`${base}/releases?per_page=50`, {
      headers,
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (relRes.ok) {
      const data = (await relRes.json()) as Array<{
        tag_name: string;
        name: string;
        body: string | null;
        published_at: string | null;
        html_url: string;
        prerelease: boolean;
        draft: boolean;
      }>;
      for (const r of data) {
        if (r.draft) continue;
        entries.push({
          tag: r.tag_name,
          title: r.name || r.tag_name,
          body: (r.body ?? "").trim(),
          date: r.published_at,
          url: r.html_url,
          prerelease: r.prerelease,
          source: "release",
        });
      }
    } else {
      fetchError = `Releases API ${relRes.status}`;
    }
  } catch {
    fetchError = "Failed to reach GitHub.";
  }

  if (entries.length === 0) {
    try {
      const tagRes = await fetch(`${base}/tags?per_page=50`, {
        headers,
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (tagRes.ok) {
        const tags = (await tagRes.json()) as Array<{ name: string }>;
        for (const t of tags) {
          entries.push({
            tag: t.name,
            title: t.name,
            body: "",
            date: null,
            url: `https://github.com/${owner}/${name}/releases/tag/${encodeURIComponent(t.name)}`,
            prerelease: false,
            source: "tag",
          });
        }
        fetchError = null;
      } else if (!fetchError) {
        fetchError = `Tags API ${tagRes.status}`;
      }
    } catch {
      if (!fetchError) fetchError = "Failed to load tags.";
    }
  }

  return {
    entries,
    repo: `${owner}/${name}`,
    error: entries.length === 0 ? fetchError : null,
  };
}

/** Commit subjects that say nothing to a reader of the changelog. */
const NOISE_COMMIT = /^(merge\b|new build$|wip$|bump version\b)/i;

/** How many days of commits a commit-based changelog lists. */
const COMMIT_DAYS = 30;

/**
 * For repos that ship without GitHub releases (the Shopify app is released through the Shopify
 * App Store): the default branch's recent commits, one entry per UTC day, newest first.
 */
export async function fetchGithubCommitChangelog(
  repoFull: string,
): Promise<GithubChangelogResult> {
  const parsed = parseRepo(repoFull);
  if (!parsed) {
    return { entries: [], repo: repoFull, error: "Invalid repo (expected owner/name)." };
  }
  const { owner, name } = parsed;
  const repo = `${owner}/${name}`;
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/commits?per_page=100`, {
      headers: githubHeaders(),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return { entries: [], repo, error: `Commits API ${res.status}` };
    const data = (await res.json()) as Array<{
      sha: string;
      html_url: string;
      parents: unknown[];
      commit: { message: string; author: { date: string } | null; committer: { date: string } | null };
    }>;

    const days = new Map<string, Array<{ subject: string; url: string; sha: string; date: string }>>();
    for (const c of data) {
      if (c.parents.length > 1) continue;
      const subject = c.commit.message.split("\n")[0].trim();
      const date = c.commit.author?.date ?? c.commit.committer?.date;
      if (!subject || !date || NOISE_COMMIT.test(subject)) continue;
      const day = date.slice(0, 10);
      const list = days.get(day) ?? [];
      list.push({ subject, url: c.html_url, sha: c.sha, date });
      days.set(day, list);
    }

    const entries: ChangelogEntry[] = [...days.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, COMMIT_DAYS)
      .map(([day, commits]) => {
        const next = new Date(`${day}T00:00:00Z`);
        next.setUTCDate(next.getUTCDate() + 1);
        return {
          tag: `commits-${day}`,
          title: commits.map((c) => c.subject).join(" · "),
          body: "",
          commits: commits.map(({ subject, sha, url }) => ({ subject, sha: sha.slice(0, 7), url })),
          // Newest commit of the day, so entries sort and display like releases.
          date: commits[0].date,
          url: `https://github.com/${repo}/commits?since=${day}T00:00:00Z&until=${next.toISOString().slice(0, 10)}T00:00:00Z`,
          prerelease: false,
          source: "commits" as const,
        };
      });
    return { entries, repo, error: null };
  } catch {
    return { entries: [], repo, error: "Failed to reach GitHub." };
  }
}

function semverCoreParts(v: string): number[] {
  const core = v.split("-")[0].split(".");
  return core.map((p) => {
    const n = parseInt(p, 10);
    return Number.isFinite(n) ? n : 0;
  });
}

/** Descending semver: a after b => positive. */
function compareSemverDesc(a: string, b: string): number {
  const pa = semverCoreParts(a);
  const pb = semverCoreParts(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (db !== da) return db - da;
  }
  return b.localeCompare(a);
}

/**
 * Published versions from registry.npmjs.org (newest first).
 */
export async function fetchNpmPackageVersions(
  packageName: string,
): Promise<NpmChangelogResult> {
  const encoded = encodeURIComponent(packageName);
  const url = `https://registry.npmjs.org/${encoded}`;
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      return {
        entries: [],
        packageName,
        error: `npm registry ${res.status}`,
      };
    }
    const data = (await res.json()) as {
      versions?: Record<string, unknown>;
      time?: Record<string, string>;
    };
    const versionKeys = Object.keys(data.versions ?? {});
    if (versionKeys.length === 0) {
      return {
        entries: [],
        packageName,
        error: "No versions in registry response.",
      };
    }
    const time = data.time ?? {};
    const sorted = [...versionKeys].sort(compareSemverDesc);
    const pkgEnc = encodeURIComponent(packageName);
    const entries: NpmChangelogEntry[] = sorted.map((version) => ({
      version,
      date: time[version] ?? null,
      url: `https://www.npmjs.com/package/${pkgEnc}/v/${encodeURIComponent(version)}`,
    }));
    return { entries, packageName, error: null };
  } catch {
    return {
      entries: [],
      packageName,
      error: "Failed to reach registry.npmjs.org.",
    };
  }
}

/** The Intastellar Consents platform (dashboard + APIs); Analytics and Shield ship from it too. */
const DEFAULT_CONSENTS_REPO = "Intastellar-Solutions-International/intastellar-consents-platform";
const DEFAULT_CONSENTS_BANNER_REPO = "felixaschultz/intastellar-consents-banner";
const DEFAULT_CONSENTS_SHOPIFY_REPO = "felixaschultz/Intastellar-consents-shopify";
const DEFAULT_SIGNIN_REPO = "Intastellar-Solutions-International/intastellar-signin";
const DEFAULT_SIGNIN_NPM_PACKAGE = "@intastellar/signin-sdk-react";

export type RenderedChangelogEntry = ChangelogEntry & {
  renderedBody: string;
  /** Notes long enough that the page shows them collapsed at first. */
  long: boolean;
};

/** Release notes longer than this (in markdown characters), or with images, start collapsed. */
const LONG_NOTES_CHARS = 1200;

/** Section headings that get a coloured label, matched on their text. */
const SECTION_KINDS: Array<[RegExp, string]> = [
  [/^(added|new features?\b|features?\b)/i, "added"],
  [/^(changed|what's changed|improve|updated?\b)/i, "changed"],
  [/^(fix|bug ?fix)/i, "fixed"],
  [/^(removed|deprecated|breaking)/i, "removed"],
  [/^security\b/i, "security"],
  [/^(known (issues|limitations)|setup notes|notes?\b|upgrad)/i, "note"],
];

/**
 * Release headings come in every level and wording. Tag the familiar ones ("Added",
 * "Bug fixes", …) with `data-kind` for a coloured label, and drop a heading that only repeats
 * the version ("## v1.6.0 — 2026-07-14"), which the page already shows.
 */
function decorateNotes(html: string): string {
  return html.replace(/<h([1-6])>([\s\S]*?)<\/h\1>/g, (_, level: string, inner: string) => {
    const text = inner
      .replace(/<[^>]+>/g, "")
      .replace(/&#x27;|&#39;|’/g, "'")
      .trim();
    if (/^v?\d+(\.\d+)+\b/.test(text)) return "";
    const kind = SECTION_KINDS.find(([re]) => re.test(text))?.[1];
    return kind ? `<h${level} data-kind="${kind}">${inner}</h${level}>` : `<h${level}>${inner}</h${level}>`;
  });
}
export type RenderedGithubChangelog = Omit<GithubChangelogResult, "entries"> & {
  entries: RenderedChangelogEntry[];
};

/**
 * WordPress plugins publish their release notes on WordPress.org (the readme's "Changelog"
 * section). `repo` holds the plugin slug.
 */
const WORDPRESS_API = "https://api.wordpress.org/plugins/info/1.2/";
const WORDPRESS_SVN = "https://plugins.svn.wordpress.org";

/** WebDAV request against the plugin's SVN `tags/` folder. */
async function svnTagsRequest(slug: string, method: "PROPFIND" | "REPORT", body: string, depth?: string) {
  const res = await fetch(`${WORDPRESS_SVN}/${encodeURIComponent(slug)}/tags/`, {
    method,
    headers: { "Content-Type": "text/xml", ...(depth ? { Depth: depth } : {}) },
    body: `<?xml version="1.0" encoding="utf-8"?>${body}`,
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  return res.ok ? res.text() : null;
}

/**
 * When each version was tagged: the revision that *added* `tags/<version>/`, from the SVN log
 * of the `tags/` folder. The WordPress.org API has no per-version dates, and a tag folder's
 * last-modified time is no substitute: one later commit that patches files across old tags
 * (as r3590399 did) would re-date them all.
 *
 * A tag created after a higher version's tag was backfilled, so its date says nothing about
 * when that version shipped; those versions get no date rather than a wrong one.
 */
async function fetchWordpressTagDates(slug: string): Promise<Map<string, string>> {
  const dates = new Map<string, string>();
  try {
    // The log report needs a start revision: the folder's latest, from a one-item PROPFIND.
    const head = await svnTagsRequest(
      slug,
      "PROPFIND",
      '<propfind xmlns="DAV:"><prop><version-name/></prop></propfind>',
      "0",
    );
    const headRev = head?.match(/<[\w:]*version-name>(\d+)</)?.[1];
    if (!headRev) return dates;

    const log = await svnTagsRequest(
      slug,
      "REPORT",
      `<S:log-report xmlns:S="svn:"><S:start-revision>${headRev}</S:start-revision><S:end-revision>0</S:end-revision><S:discover-changed-paths/><S:revprop>svn:date</S:revprop><S:path></S:path></S:log-report>`,
    );
    if (!log) return dates;

    const tagPath = new RegExp(`^/${slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/tags/([^/]+)/?$`);
    // Newest first; keep overwriting so a re-created tag ends on its first creation.
    for (const [, item] of log.matchAll(/<S:log-item>([\s\S]*?)<\/S:log-item>/g)) {
      const date = item.match(/<S:date>([^<]+)</)?.[1];
      if (!date) continue;
      for (const [, path] of item.matchAll(/<S:(?:added|replaced)-path[^>]*>([^<]+)</g)) {
        const version = tagPath.exec(path.trim())?.[1];
        if (version) dates.set(decodeURIComponent(version), new Date(date).toISOString());
      }
    }

    // Drop backfilled tags: walking versions high to low, a date later than one already seen.
    // An hour's grace keeps tags made in one sitting, slightly out of order.
    const BACKFILL_GRACE_MS = 60 * 60 * 1000;
    const byVersionDesc = [...dates.keys()].sort(compareSemverDesc);
    let earliest = Infinity;
    for (const v of byVersionDesc) {
      const t = Date.parse(dates.get(v)!);
      if (t > earliest + BACKFILL_GRACE_MS) dates.delete(v);
      else earliest = Math.min(earliest, t);
    }
  } catch {
    // Dates are a nicety: entries without one still list, in changelog order.
  }
  return dates;
}

/** Tag date for a readme version; "2.0.0" also finds a tag named "2.0". */
function tagDate(dates: Map<string, string>, version: string): string | undefined {
  return dates.get(version) ?? dates.get(version.replace(/(\.0)+$/, "")) ?? dates.get(`${version}.0`);
}

/** Release notes of a WordPress.org plugin, one entry per version heading, newest first. */
export async function fetchWordpressChangelog(slug: string): Promise<RenderedGithubChangelog> {
  const url = new URL(WORDPRESS_API);
  url.searchParams.set("action", "plugin_information");
  url.searchParams.set("request[slug]", slug);
  try {
    const [res, dates] = await Promise.all([
      fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }),
      fetchWordpressTagDates(slug),
    ]);
    if (!res.ok) return { entries: [], repo: slug, error: `WordPress.org ${res.status}` };
    const data = (await res.json()) as { sections?: { changelog?: string }; error?: string };
    if (data.error) return { entries: [], repo: slug, error: `WordPress.org: ${data.error}` };
    const html = data.sections?.changelog ?? "";
    // WordPress.org renders each "= 1.2.0 =" readme heading as <h4>1.2.0</h4>.
    const parts = html.split(/<h4>([\s\S]*?)<\/h4>/);
    const entries: RenderedChangelogEntry[] = [];
    for (let i = 1; i < parts.length; i += 2) {
      const heading = parts[i].replace(/<[^>]+>/g, "").trim();
      const version = heading.match(/\d+(?:\.\d+)+/)?.[0];
      if (!version) continue;
      const body = parts[i + 1].trim();
      const headingDate = heading.match(/\d{4}-\d{2}-\d{2}/)?.[0];
      entries.push({
        tag: version,
        title: version,
        body: "",
        date: tagDate(dates, version) ?? (headingDate ? `${headingDate}T00:00:00Z` : null),
        url: `https://wordpress.org/plugins/${slug}/#developers`,
        prerelease: false,
        source: "wordpress",
        renderedBody: decorateNotes(body),
        // HTML runs longer than the markdown the GitHub limit is set for.
        long: body.length > LONG_NOTES_CHARS * 1.5 || /<img\b/i.test(body),
      });
    }
    return { entries, repo: slug, error: null };
  } catch {
    return { entries: [], repo: slug, error: "Failed to reach WordPress.org." };
  }
}

export type ChangelogData = {
  /** Intastellar Consents platform releases, minus those that belong to Analytics or Shield. */
  consents: RenderedGithubChangelog;
  /** The Intastellar Consents Shopify app, from its commit history (it has no GitHub releases). */
  consentsShopify: RenderedGithubChangelog;
  /** The Intastellar Consents cookie banner script. */
  consentsBanner: RenderedGithubChangelog;
  /** The Intastellar Consents WordPress plugin, from WordPress.org. */
  consentsWordpress: RenderedGithubChangelog;
  /** The Intastellar Shield WordPress plugin, from WordPress.org. */
  shieldWordpress: RenderedGithubChangelog;
  signinGithub: RenderedGithubChangelog;
  analytics: RenderedGithubChangelog;
  /** Intastellar Analytics ships in the Intastellar Consents repo unless a separate repo is configured. */
  analyticsInConsentsRepo: boolean;
  shield: RenderedGithubChangelog;
  /** Intastellar Shield ships in the Intastellar Consents repo unless a separate repo is configured. */
  shieldInConsentsRepo: boolean;
  signinNpm: NpmChangelogResult;
};

async function renderEntries(result: GithubChangelogResult): Promise<RenderedGithubChangelog> {
  return {
    ...result,
    entries: await Promise.all(
      result.entries.map(async (e) => ({
        ...e,
        renderedBody: e.body ? decorateNotes(await markdownToHtml(e.body)) : "",
        // Screenshots make even short notes tall.
        long: e.body.length > LONG_NOTES_CHARS || /!\[|<img\b/i.test(e.body),
      })),
    ),
  };
}

/**
 * Intastellar Analytics ships in the Intastellar Consents repo. A release counts as an Analytics
 * release when its name contains "Intastellar Analytics" or its tag starts with `analytics-`
 * (e.g. `analytics-v1.0.0`).
 */
export function isAnalyticsRelease(e: { title: string; tag: string }): boolean {
  return /intastellar analytics/i.test(e.title) || /^analytics-/i.test(e.tag);
}

/** Same rule for Intastellar Shield: "Intastellar Shield" in the name, or a `shield-` tag. */
export function isShieldRelease(e: { title: string; tag: string }): boolean {
  return /intastellar shield/i.test(e.title) || /^shield-/i.test(e.tag);
}

const DEFAULT_CONSENTS_WORDPRESS_SLUG = "intastellar-gdpr-cookie-banner";
const DEFAULT_SHIELD_WORDPRESS_SLUG = "intastellar-shield";

const EMPTY: GithubChangelogResult = { entries: [], repo: "", error: null };

function envRepo(name: string, fallback: string): string {
  return (process.env[name] ?? fallback).trim();
}

async function fetchChangelogData(): Promise<ChangelogData> {
  const consentsRepo = envRepo("CHANGELOG_GITHUB_REPO", DEFAULT_CONSENTS_REPO);
  const bannerRepo = envRepo("CONSENTS_BANNER_CHANGELOG_GITHUB_REPO", DEFAULT_CONSENTS_BANNER_REPO);
  const shopifyRepo = envRepo("SHOPIFY_CHANGELOG_GITHUB_REPO", DEFAULT_CONSENTS_SHOPIFY_REPO);
  const signinRepo = envRepo("SIGNIN_CHANGELOG_GITHUB_REPO", DEFAULT_SIGNIN_REPO);
  const signinNpmPackage = envRepo("SIGNIN_NPM_PACKAGE", DEFAULT_SIGNIN_NPM_PACKAGE);
  const analyticsRepo = envRepo("ANALYTICS_CHANGELOG_GITHUB_REPO", "");
  const shieldRepo = envRepo("SHIELD_CHANGELOG_GITHUB_REPO", "");
  const ownAnalytics = Boolean(analyticsRepo) && analyticsRepo !== consentsRepo;
  const ownShield = Boolean(shieldRepo) && shieldRepo !== consentsRepo;

  const consentsWpSlug = envRepo("CONSENTS_WORDPRESS_SLUG", DEFAULT_CONSENTS_WORDPRESS_SLUG);
  const shieldWpSlug = envRepo("SHIELD_WORDPRESS_SLUG", DEFAULT_SHIELD_WORDPRESS_SLUG);

  const [raw, signinNpm, consentsWordpress, shieldWordpress] = await Promise.all([
    Promise.all([
      fetchGithubChangelog(consentsRepo),
      fetchGithubCommitChangelog(shopifyRepo),
      fetchGithubChangelog(bannerRepo),
      fetchGithubChangelog(signinRepo),
      ownAnalytics ? fetchGithubChangelog(analyticsRepo) : EMPTY,
      ownShield ? fetchGithubChangelog(shieldRepo) : EMPTY,
    ]),
    fetchNpmPackageVersions(signinNpmPackage),
    fetchWordpressChangelog(consentsWpSlug),
    fetchWordpressChangelog(shieldWpSlug),
  ]);
  const [platform, consentsShopify, consentsBanner, signinGithub, ownAnalyticsData, ownShieldData] =
    await Promise.all(raw.map(renderEntries));

  const inPlatform = (pick: (e: RenderedChangelogEntry) => boolean) => ({
    ...platform,
    entries: platform.entries.filter(pick),
  });
  const analytics = ownAnalytics ? ownAnalyticsData : inPlatform(isAnalyticsRelease);
  const shield = ownShield ? ownShieldData : inPlatform(isShieldRelease);

  return {
    // Releases that went to the Analytics or Shield tab are not listed again under Consents.
    consents: inPlatform(
      (e) => !(!ownAnalytics && isAnalyticsRelease(e)) && !(!ownShield && isShieldRelease(e)),
    ),
    consentsShopify,
    consentsBanner,
    consentsWordpress,
    shieldWordpress,
    signinGithub,
    analytics,
    analyticsInConsentsRepo: !ownAnalytics,
    shield,
    shieldInConsentsRepo: !ownShield,
    signinNpm,
  };
}

/** Fresh for 10 minutes; also keeps unauthenticated GitHub calls well under the hourly rate limit. */
const CHANGELOG_TTL_MS = 10 * 60 * 1000;
let cached: { data: ChangelogData; at: number } | null = null;
let inflight: Promise<ChangelogData> | null = null;

function hasUpstreamError(d: ChangelogData): boolean {
  return [
    d.consents,
    d.consentsShopify,
    d.consentsBanner,
    d.consentsWordpress,
    d.shieldWordpress,
    d.signinGithub,
    d.analytics,
    d.shield,
    d.signinNpm,
  ].some((r) => Boolean(r.error));
}

/**
 * Changelog for all products, cached per server instance. Concurrent requests share one upstream
 * fetch, and a failed refresh keeps serving the last good copy instead of an error page.
 */
export async function getChangelogData(): Promise<ChangelogData> {
  if (cached && Date.now() - cached.at < CHANGELOG_TTL_MS) return cached.data;
  inflight ??= fetchChangelogData().finally(() => {
    inflight = null;
  });
  const fresh = await inflight;
  if (!hasUpstreamError(fresh)) {
    cached = { data: fresh, at: Date.now() };
    return fresh;
  }
  return cached?.data ?? fresh;
}

export type ChangelogProduct = "consents" | "analytics" | "shield" | "accounts";

/** Sub-tab of the Consents changelog (`source` search param); the platform when absent. */
export type ConsentsSource = "platform" | "shopify" | "banner" | "wordpress";

/** Sub-tab of the Shield changelog (`source` search param). */
export type ShieldSource = "platform" | "wordpress";

export type LatestChangelogEntry = {
  product: ChangelogProduct;
  /** Set for entries that are not platform releases, to link to the right sub-tab. */
  source?: "shopify" | "banner" | "wordpress";
  title: string;
  date: string;
};

/** Newest dated entries across all products, for the home page strip. */
export async function getLatestChangelogEntries(limit = 3): Promise<LatestChangelogEntry[]> {
  const d = await getChangelogData();
  const fromGithub = (
    product: ChangelogProduct,
    r: RenderedGithubChangelog,
    source?: LatestChangelogEntry["source"],
    titlePrefix = "",
  ): LatestChangelogEntry[] =>
    r.entries.flatMap((e) =>
      e.date ? [{ product, title: titlePrefix + (e.title || e.tag), date: e.date, ...(source && { source }) }] : [],
    );
  const accounts = fromGithub("accounts", d.signinGithub);
  /** npm patch releases are frequent; only use them when the repo has no dated releases. */
  const accountsNpm = accounts.length
    ? []
    : d.signinNpm.entries.flatMap((e) =>
        e.date
          ? [{ product: "accounts" as const, title: `${d.signinNpm.packageName} ${e.version}`, date: e.date }]
          : [],
      );
  /** The Shopify app commits most days: show only its latest day so releases stay visible. */
  const shopify = fromGithub("consents", d.consentsShopify, "shopify", "Shopify: ").slice(0, 1);
  const all: LatestChangelogEntry[] = [
    ...fromGithub("consents", d.consents),
    ...shopify,
    ...fromGithub("consents", d.consentsBanner, "banner"),
    ...fromGithub("consents", d.consentsWordpress, "wordpress", "WordPress plugin "),
    ...fromGithub("analytics", d.analytics),
    ...fromGithub("shield", d.shield),
    ...fromGithub("shield", d.shieldWordpress, "wordpress", "WordPress plugin "),
    ...accounts,
    ...accountsNpm,
  ];
  return all.sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit);
}
