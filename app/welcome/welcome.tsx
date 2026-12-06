import { Link } from "react-router";

import { docHref, getDefaultVersionSlug } from "~/lib/docs-versions";
import { withLocalePrefix } from "~/lib/i18n/localized-path";
import { requestOpenSearch } from "~/lib/search-overlay-context";
import { useI18n } from "~/providers/i18n-provider";
import { ArrowRightIcon, SparkleIcon } from "~/components/ui/icons";

function DecoConsents({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 200 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect
        x="24"
        y="20"
        width="152"
        height="88"
        rx="10"
        className="fill-sky-200/60 dark:fill-sky-400/20"
      />
      <rect
        x="40"
        y="36"
        width="88"
        height="8"
        rx="4"
        className="fill-sky-400/50 dark:fill-sky-300/40"
      />
      <rect
        x="40"
        y="52"
        width="120"
        height="6"
        rx="3"
        className="fill-sky-300/40 dark:fill-sky-400/25"
      />
      <rect
        x="40"
        y="66"
        width="96"
        height="6"
        rx="3"
        className="fill-sky-300/40 dark:fill-sky-400/25"
      />
      <circle cx="160" cy="78" r="22" className="fill-sky-500/30 dark:fill-sky-400/35" />
      <path
        d="M154 78l6 6 12-14"
        className="stroke-sky-600 dark:stroke-sky-300"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DecoAccounts({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 200 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect
        x="48"
        y="24"
        width="104"
        height="76"
        rx="12"
        className="fill-violet-200/70 dark:fill-violet-400/15"
      />
      <circle cx="100" cy="52" r="18" className="fill-violet-400/45 dark:fill-violet-300/35" />
      <path
        d="M70 92c6-14 54-14 60 0"
        className="stroke-violet-500/50 dark:stroke-violet-300/45"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <rect
        x="152"
        y="44"
        width="28"
        height="36"
        rx="6"
        className="fill-violet-300/50 dark:fill-violet-500/25"
      />
    </svg>
  );
}

function DecoAnalytics({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 200 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect x="18" y="76" width="22" height="32" rx="3" className="fill-emerald-400/45 dark:fill-emerald-400/30" />
      <rect x="50" y="58" width="22" height="50" rx="3" className="fill-emerald-500/55 dark:fill-emerald-400/45" />
      <rect x="82" y="38" width="22" height="70" rx="3" className="fill-emerald-500/65 dark:fill-emerald-400/55" />
      <rect x="114" y="48" width="22" height="60" rx="3" className="fill-emerald-500/55 dark:fill-emerald-400/45" />
      <rect x="146" y="24" width="22" height="84" rx="3" className="fill-emerald-600/50 dark:fill-emerald-400/60" />
      <path
        d="M29 72 L61 54 L93 34 L125 44 L157 20"
        className="stroke-emerald-500/65 dark:stroke-emerald-300/55"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="29" cy="72" r="3.5" className="fill-emerald-500/80 dark:fill-emerald-300/70" />
      <circle cx="157" cy="20" r="3.5" className="fill-emerald-500/80 dark:fill-emerald-300/70" />
    </svg>
  );
}

function DecoPlatform({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 200 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect
        x="28"
        y="28"
        width="144"
        height="64"
        rx="8"
        className="fill-amber-200/50 dark:fill-amber-400/12"
      />
      <path
        d="M44 52h112M44 68h72M44 84h96"
        className="stroke-amber-600/35 dark:stroke-amber-300/30"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <rect
        x="132"
        y="72"
        width="40"
        height="28"
        rx="6"
        className="fill-brand/25 dark:fill-brand/20"
      />
    </svg>
  );
}

type ProductTone = "sky" | "emerald" | "violet" | "amber";

/** Tinted illustration panel + CTA color per product; the card chrome itself is shared. */
const TONE_CLASSES: Record<ProductTone, { panel: string; cta: string }> = {
  sky: {
    panel: "from-sky-50 to-sky-100/40 dark:from-sky-400/[0.07] dark:to-transparent",
    cta: "text-sky-700 dark:text-sky-300",
  },
  emerald: {
    panel: "from-emerald-50 to-emerald-100/40 dark:from-emerald-400/[0.07] dark:to-transparent",
    cta: "text-emerald-700 dark:text-emerald-300",
  },
  violet: {
    panel: "from-violet-50 to-violet-100/40 dark:from-violet-400/[0.07] dark:to-transparent",
    cta: "text-violet-700 dark:text-violet-300",
  },
  amber: {
    panel: "from-amber-50 to-amber-100/40 dark:from-amber-400/[0.07] dark:to-transparent",
    cta: "text-accent",
  },
};

function ProductCard({
  to,
  tone,
  title,
  body,
  cta,
  Deco,
}: {
  to: string;
  tone: ProductTone;
  title: string;
  body: string;
  cta: string;
  Deco: (props: { className?: string }) => React.ReactNode;
}) {
  const c = TONE_CLASSES[tone];
  return (
    <Link to={to} className="card-interactive group flex flex-col overflow-hidden">
      <div
        className={`pointer-events-none flex justify-center border-b border-line bg-linear-to-b px-6 pt-6 ${c.panel}`}
      >
        <Deco className="h-24 w-full max-w-44 transition-transform duration-300 group-hover:scale-[1.03]" />
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h2 className="text-base font-semibold tracking-tight text-fg">{title}</h2>
        <p className="mt-1.5 flex-1 text-sm leading-relaxed text-fg-muted">{body}</p>
        <span className={`mt-5 inline-flex items-center gap-1.5 text-sm font-semibold ${c.cta}`}>
          {cta}
          <ArrowRightIcon className="transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}

export function Welcome() {
  const { t, locale } = useI18n();
  const lp = (path: string) => withLocalePrefix(path, locale);
  const vCb = getDefaultVersionSlug("cookie-banner");
  const vAcc = getDefaultVersionSlug("accounts-sign-in");
  const vAna = getDefaultVersionSlug("analytics");

  const jsStart = docHref(locale, "cookie-banner", vCb, "javascript/getting-started");
  const accStart = docHref(locale, "accounts-sign-in", vAcc, "web/getting-started");

  const products = [
    {
      to: docHref(locale, "cookie-banner", vCb),
      tone: "sky",
      title: t("home.cardConsentsTitle"),
      body: t("home.cardConsentsBody"),
      cta: t("home.cardConsentsCta"),
      Deco: DecoConsents,
    },
    {
      to: docHref(locale, "analytics", vAna),
      tone: "emerald",
      title: t("home.cardAnalyticsTitle"),
      body: t("home.cardAnalyticsBody"),
      cta: t("home.cardAnalyticsCta"),
      Deco: DecoAnalytics,
    },
    {
      to: docHref(locale, "accounts-sign-in", vAcc),
      tone: "violet",
      title: t("home.cardAccountsTitle"),
      body: t("home.cardAccountsBody"),
      cta: t("home.cardAccountsCta"),
      Deco: DecoAccounts,
    },
    {
      to: lp("/docs"),
      tone: "amber",
      title: t("home.cardAllTitle"),
      body: t("home.cardAllBody"),
      cta: t("home.cardAllCta"),
      Deco: DecoPlatform,
    },
  ] as const;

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
        <div className="mx-auto max-w-7xl px-4 pb-16 pt-14 sm:pb-20 sm:pt-20">
          <div className="max-w-3xl">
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
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link to={lp("/docs")} className="btn-primary px-5 py-2.5">
              {t("home.cardAllCta")}
              <ArrowRightIcon />
            </Link>
            <button
              type="button"
              onClick={() => requestOpenSearch()}
              className="btn-secondary px-4 py-2.5 font-medium text-fg-soft"
            >
              <SparkleIcon className="size-4 text-accent" />
              {t("home.searchDocs")}
              <kbd className="ml-1 hidden rounded border border-line bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-fg-subtle sm:inline">
                ⌘K
              </kbd>
            </button>
          </div>
        </div>
      </section>

      {/* Products */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:py-16">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((p) => (
            <ProductCard key={p.to} {...p} />
          ))}
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-3">
          <Link to={jsStart} className="btn-secondary font-medium text-fg-soft">
            {t("home.quickConsents")}
            <ArrowRightIcon className="opacity-60" />
          </Link>
          <Link to={accStart} className="btn-secondary font-medium text-fg-soft">
            {t("home.quickAccounts")}
            <ArrowRightIcon className="opacity-60" />
          </Link>
          <Link to={lp("/account/login")} className="btn-ghost font-medium sm:ml-auto">
            {t("home.signInPortal")}
            <ArrowRightIcon className="opacity-60" />
          </Link>
        </div>
      </section>

      {/* Secondary band */}
      <section className="border-t border-line bg-surface-muted py-16">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {t("home.bandTitle")}
            </h2>
            <p className="mt-3 text-base leading-relaxed text-fg-muted">{t("home.bandBody")}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => requestOpenSearch()}
              className="btn btn-inverse px-5 py-2.5"
            >
              <SparkleIcon className="size-4" />
              {t("home.openSearch")}
            </button>
            <Link to={lp("/changelog")} className="btn-secondary px-5 py-2.5">
              {t("home.changelog")}
            </Link>
            <Link to={lp("/account/api-keys")} className="btn-secondary px-5 py-2.5">
              {t("home.apiKeys")}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
