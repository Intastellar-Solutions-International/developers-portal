import { Suspense, type ReactNode } from "react";
import { Await, Link } from "react-router";

import { CodeTabs } from "~/components/code-tabs";
import { ArrowRightIcon, ClockIcon, SparkleIcon } from "~/components/ui/icons";
import type { LatestChangelogEntry } from "~/lib/changelog.server";
import { docHref, getDefaultVersionSlug } from "~/lib/docs-versions";
import { formatDateMedium } from "~/lib/format-datetime";
import { withLocalePrefix } from "~/lib/i18n/localized-path";
import { requestOpenSearch } from "~/lib/search-overlay-context";
import { useI18n } from "~/providers/i18n-provider";
import type { HomeLoaderData } from "~/routes/home";
import { ShortcutHint } from "~/components/shortcut-hint";

type Tone = "sky" | "emerald" | "violet" | "amber";

/** Product tag colors, shared by task cards and the changelog strip. */
const TAG_CLASSES: Record<Tone, string> = {
  sky: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  emerald: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  violet: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
  amber: "bg-accent-soft text-accent",
};

const PRODUCT_TONE: Record<LatestChangelogEntry["product"], Tone> = {
  consents: "sky",
  analytics: "emerald",
  shield: "amber",
  accounts: "violet",
};

const PRODUCT_NAME_KEY: Record<LatestChangelogEntry["product"], string> = {
  consents: "nav.intastellarConsents",
  analytics: "nav.intastellarAnalytics",
  shield: "nav.intastellarShield",
  accounts: "nav.intastellarAccounts",
};

/** Changelog tab for each product (see `platform` search param in routes/changelog.tsx). */
const CHANGELOG_PLATFORM: Record<LatestChangelogEntry["product"], string> = {
  consents: "consents",
  analytics: "analytics",
  shield: "shield",
  accounts: "signin",
};

function changelogEntryPath(e: LatestChangelogEntry): string {
  const sp = new URLSearchParams({ platform: CHANGELOG_PLATFORM[e.product] });
  if (e.consentsSource) sp.set("source", e.consentsSource);
  return `/changelog?${sp.toString()}`;
}

function ProductTag({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${TAG_CLASSES[tone]}`}>
      {children}
    </span>
  );
}

function TaskCard({
  to,
  tone,
  product,
  title,
  body,
  time,
  cta,
  preview,
}: {
  to: string;
  tone: Tone;
  product: string;
  title: string;
  body: string;
  time: string;
  cta: string;
  preview: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <Link to={to} className="card-interactive group flex flex-col p-5 hover:border-brand/50">
      <div className="flex items-center justify-between gap-3">
        <ProductTag tone={tone}>{product}</ProductTag>
        <span className="inline-flex items-center gap-1 text-xs text-fg-subtle">
          <ClockIcon className="size-3.5" />
          <span className="sr-only">{t("home.timeEstimateAria")}: </span>
          {time}
        </span>
      </div>
      <h3 className="mt-4 text-base font-semibold tracking-tight text-fg">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">{body}</p>
      <div className="mt-4 flex-1">{preview}</div>
      <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-accent">
        {cta}
        <ArrowRightIcon className="transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

function SnippetPreview({ html }: { html: string }) {
  return (
    <div
      className="code-frame [&_pre.shiki]:px-3 [&_pre.shiki]:py-2.5 [&_pre.shiki]:text-[0.72rem]"
      aria-hidden
      // Highlighted on the server from static snippets in routes/home.tsx.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/** A small crop of the API keys screen instead of code. */
function ApiKeyPreview() {
  const { t } = useI18n();
  return (
    <div className="code-frame flex items-center justify-between gap-3 px-3 py-2.5" aria-hidden>
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-fg-subtle">{t("home.taskApiKeyMask")}</p>
        <p className="truncate font-mono text-xs text-fg">inta_live_••••••••••••</p>
      </div>
    </div>
  );
}

function LatestChangelog({ entries }: { entries: LatestChangelogEntry[] | null }) {
  const { t, locale } = useI18n();
  if (!entries?.length) {
    return <p className="text-sm text-fg-subtle">{t("home.latestError")}</p>;
  }
  return (
    <ul className="grid gap-3 md:grid-cols-3">
      {entries.map((e) => (
        <li key={`${e.product}-${e.title}-${e.date}`}>
          <Link
            to={withLocalePrefix(changelogEntryPath(e), locale)}
            className="card-interactive flex h-full flex-col gap-2 p-4 hover:border-brand/50"
          >
            <div className="flex items-center justify-between gap-2">
              <ProductTag tone={PRODUCT_TONE[e.product]}>{t(PRODUCT_NAME_KEY[e.product])}</ProductTag>
              <time dateTime={e.date} className="text-xs text-fg-subtle">
                {formatDateMedium(e.date)}
              </time>
            </div>
            <p className="line-clamp-2 text-sm font-medium text-fg">{e.title}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function LatestSkeleton() {
  return (
    <ul className="grid gap-3 md:grid-cols-3" aria-hidden>
      {[0, 1, 2].map((i) => (
        <li key={i} className="h-[5.5rem] animate-pulse rounded-xl border border-line bg-surface" />
      ))}
    </ul>
  );
}

export function Welcome({ data }: { data: HomeLoaderData }) {
  const { t, locale } = useI18n();
  const lp = (path: string) => withLocalePrefix(path, locale);
  const vCb = getDefaultVersionSlug("cookie-banner");
  const vAcc = getDefaultVersionSlug("accounts-sign-in");
  const vAna = getDefaultVersionSlug("analytics");

  const consentsStart = docHref(locale, "cookie-banner", vCb, "quickstart");
  const analyticsStart = docHref(locale, "analytics", vAna, "getting-started");
  const accountsStart = docHref(locale, "accounts-sign-in", vAcc, "web/integrating-react-and-javascript");

  /** Each tab links to the guide its snippet comes from. */
  const fullQuickstart = t("home.fullQuickstart");
  const heroTabs = [
    { id: "consents", label: t("home.tabConsents"), ...data.hero.consents, footer: { href: consentsStart, label: fullQuickstart } },
    { id: "analytics", label: t("home.tabAnalytics"), ...data.hero.analytics, footer: { href: analyticsStart, label: fullQuickstart } },
    { id: "accounts", label: t("home.tabAccounts"), ...data.hero.accounts, footer: { href: accountsStart, label: fullQuickstart } },
  ];

  return (
    <div className="text-fg">
      {/* Hero */}
      <section className="relative isolate overflow-hidden border-b border-line">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60rem_28rem_at_15%_-10%,color-mix(in_srgb,var(--color-brand)_16%,transparent),transparent_70%)]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(var(--line)_1px,transparent_1px),linear-gradient(90deg,var(--line)_1px,transparent_1px)] bg-size-[3rem_3rem] opacity-50 mask-[radial-gradient(ellipse_at_top_left,black,transparent_65%)]"
        />
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 pb-14 pt-12 sm:pb-20 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)] lg:gap-14">
          <div className="min-w-0">
            <h1 className="text-4xl font-semibold tracking-[-0.03em] text-balance sm:text-6xl sm:leading-[1.05]">
              {t("home.heroTitle")}
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-fg-muted text-pretty sm:text-xl">
              {t("home.heroLead1")}
              <span className="text-fg">{t("home.heroLeadConsent")}</span>
              {t("home.heroLead2")}
              <span className="text-fg">{t("home.heroLeadSignin")}</span>
              {t("home.heroLead3")}
              <span className="font-medium text-accent">{t("home.heroLeadBrand")}</span>
              {t("home.heroLead4")}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to={consentsStart} className="btn-primary px-5 py-2.5">
                {t("home.heroPrimaryCta")}
                <ArrowRightIcon />
              </Link>
              <button
                type="button"
                onClick={() => requestOpenSearch()}
                className="btn-secondary px-4 py-2.5 font-medium text-fg-soft"
              >
                <SparkleIcon className="size-4 text-accent" />
                {t("home.searchDocs")}
                <ShortcutHint className="ml-1 hidden rounded border border-line bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-fg-subtle sm:inline" />
              </button>
            </div>
          </div>
          <div className="min-w-0">
            <CodeTabs tabs={heroTabs} label={t("home.heroCodeLabel")} />
            {/* A real crop of the banner (captured from inta.dev), not a mock-up. */}
            <figure className="mt-5 flex items-center gap-4">
              <img
                src="/images/home/consents-banner-preview.jpg"
                alt={t("home.bannerPreviewAlt")}
                width={1100}
                height={592}
                loading="lazy"
                decoding="async"
                className="w-40 shrink-0 rounded-lg border border-line shadow-card sm:w-48"
              />
              <figcaption className="text-sm text-fg-subtle">
                {t("home.bannerPreviewCaption")}
              </figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* Task-first entry points */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:py-16" aria-labelledby="home-tasks">
        <h2 id="home-tasks" className="text-2xl font-semibold tracking-tight">
          {t("home.tasksHeading")}
        </h2>
        <p className="mt-2 text-fg-muted">{t("home.tasksHint")}</p>
        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <TaskCard
            to={consentsStart}
            tone="sky"
            product={t("nav.intastellarConsents")}
            title={t("home.taskBannerTitle")}
            body={t("home.taskBannerBody")}
            time={t("home.taskBannerTime")}
            cta={t("home.taskCta")}
            preview={<SnippetPreview html={data.tasks.banner.html} />}
          />
          <TaskCard
            to={analyticsStart}
            tone="emerald"
            product={t("nav.intastellarAnalytics")}
            title={t("home.taskTrackTitle")}
            body={t("home.taskTrackBody")}
            time={t("home.taskTrackTime")}
            cta={t("home.taskCta")}
            preview={<SnippetPreview html={data.tasks.track.html} />}
          />
          <TaskCard
            to={accountsStart}
            tone="violet"
            product={t("nav.intastellarAccounts")}
            title={t("home.taskSigninTitle")}
            body={t("home.taskSigninBody")}
            time={t("home.taskSigninTime")}
            cta={t("home.taskCta")}
            preview={<SnippetPreview html={data.tasks.signin.html} />}
          />
          <TaskCard
            to={lp("/account/api-keys")}
            tone="amber"
            product={t("home.taskApiKeyProduct")}
            title={t("home.taskApiKeyTitle")}
            body={t("home.taskApiKeyBody")}
            time={t("home.taskApiKeyTime")}
            cta={t("home.taskApiKeyCta")}
            preview={<ApiKeyPreview />}
          />
        </div>
      </section>

      {/* Latest from the changelog */}
      <section className="border-t border-line bg-surface-muted py-12" aria-labelledby="home-latest">
        <div className="mx-auto max-w-7xl px-4">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="home-latest" className="text-lg font-semibold tracking-tight">
              {t("home.latestHeading")}
            </h2>
            <Link
              to={lp("/changelog")}
              className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:text-accent-hover"
            >
              {t("home.latestAll")}
              <ArrowRightIcon />
            </Link>
          </div>
          <div className="mt-5">
            <Suspense fallback={<LatestSkeleton />}>
              <Await resolve={data.latest} errorElement={<LatestChangelog entries={null} />}>
                {(entries) => <LatestChangelog entries={entries} />}
              </Await>
            </Suspense>
          </div>
        </div>
      </section>
    </div>
  );
}
