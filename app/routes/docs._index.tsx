import type { ReactNode } from "react";
import { Link, data, useLoaderData } from "react-router";

import type { Route } from "./+types/docs._index";
import { getSidebar, listProducts } from "~/lib/docs.server";
import { docHref, getDefaultVersionSlug } from "~/lib/docs-versions";
import { withLocalePrefix } from "~/lib/i18n/localized-path";
import { resolveLocaleFromRequest } from "~/lib/i18n/resolve-locale.server";
import { requestOpenSearch } from "~/lib/search-overlay-context";
import { buildDocsHubMeta, resolveMetaLocale } from "~/lib/seo";
import type { Locale } from "~/lib/i18n/locale";
import { translatePath } from "~/lib/i18n/messages";
import { useI18n } from "~/providers/i18n-provider";
import {
  ArrowRightIcon,
  ChevronDownIcon,
  ExternalLinkIcon,
  SearchIcon,
} from "~/components/ui/icons";
import { ShortcutHint } from "~/components/shortcut-hint";

/**
 * Pages each product card links to directly, as paths inside the product (matched against the
 * sidebar, so titles come localized from the docs themselves). Missing pages are skipped.
 */
const FEATURED: Record<string, string[]> = {
  "cookie-banner": ["javascript/getting-started", "frameworks/nextjs", "google-tag-manager", "shopify", "wordpress/getting-started"],
  analytics: ["getting-started", "custom-events", "consent-tiers", "dashboard"],
  shield: ["getting-started", "javascript-forms", "php-library", "siteverify-api"],
  "accounts-sign-in": ["web/getting-started", "web/integrating-react-and-javascript", "web/plain-html-css-js", "web/partner-sites", "web/sessions-and-cookies"],
  api: ["authentication", "consents", "analytics", "accounts", "errors"],
};

/** Product marks from public/images/products (the API reference has none). */
const PRODUCT_MARK: Record<string, string> = {
  "cookie-banner": "/images/products/consents.svg",
  analytics: "/images/products/analytics.svg",
  shield: "/images/products/shield.svg",
  "accounts-sign-in": "/images/products/accounts.svg",
};

export async function loader({ request }: Route.LoaderArgs) {
  const locale = resolveLocaleFromRequest(request);
  const products = await listProducts(locale);
  if (products.length === 0) {
    throw data("No documentation published yet.", { status: 404 });
  }
  const cards = await Promise.all(
    products.map(async (p) => {
      const version = getDefaultVersionSlug(p.slug);
      const sections = await getSidebar(p.slug, version, locale);
      const items = sections.flatMap((s) => s.items.map((item) => ({ ...item, section: s.heading })));
      // Several sections have a "Get started" page: name the section when a label repeats.
      const labelCount = new Map<string, number>();
      for (const item of items) labelCount.set(item.label, (labelCount.get(item.label) ?? 0) + 1);
      const featured = (FEATURED[p.slug] ?? []).flatMap((rel) => {
        const item = items.find((i) => i.href.endsWith(`/${rel}`));
        if (!item) return [];
        // Titles like "Plain HTML, CSS, and JavaScript — Intastellar Accounts" repeat the card's own heading.
        const bare = item.label.replace(new RegExp(`^${p.title}\\s+[—–-]\\s+|\\s+[—–-]\\s+${p.title}$`), "");
        const label = (labelCount.get(item.label) ?? 0) > 1 ? `${item.section} · ${bare}` : bare;
        return [{ href: item.href, label }];
      });
      return {
        slug: p.slug,
        title: p.title,
        summary: p.cardSummary ?? "",
        href: docHref(locale, p.slug, version),
        pageCount: items.length,
        featured,
      };
    }),
  );
  return { cards, locale };
}

export function meta({ data, loaderData, location, matches }: Route.MetaArgs) {
  const payload = loaderData ?? data;
  if (!payload) {
    const locale = resolveMetaLocale(matches, location.pathname);
    return [
      { title: `${translatePath(locale, "docs.hubMetaTitleCore")} · inta.dev` },
    ];
  }
  return buildDocsHubMeta(location.pathname, payload.locale);
}

/** Heading anchors on the localized Debugging page (rehype-slug of each translated heading). */
const DEBUGGING_ANCHORS: Record<Locale, { banner: string; persist: string }> = {
  en: { banner: "banner-does-not-appear", persist: "consent-choice-does-not-stick" },
  de: { banner: "banner-erscheint-nicht", persist: "einwilligungswahl-bleibt-nicht-bestehen" },
  da: { banner: "banner-vises-ikke", persist: "samtykkevalg-holder-ikke" },
  fr: { banner: "la-bannière-napparaît-pas", persist: "le-choix-de-consentement-ne-persiste-pas" },
  nl: { banner: "banner-verschijnt-niet", persist: "toestemmingskeuze-blijft-niet-bestaan" },
  "pt-br": { banner: "o-banner-não-aparece", persist: "a-escolha-de-consentimento-não-persiste" },
};

type Card = ReturnType<typeof useLoaderData<typeof loader>>["cards"][number];

function CodeGlyph({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={className} aria-hidden="true">
      <path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ProductCard({ card }: { card: Card }) {
  const { t } = useI18n();
  const mark = PRODUCT_MARK[card.slug];
  return (
    <li className="card flex flex-col p-6 transition-[border-color,box-shadow] hover:border-line-strong hover:shadow-card-hover">
      <div className="flex items-center gap-3">
        {mark ? <img src={mark} alt="" aria-hidden="true" className="h-6 w-auto shrink-0" /> : null}
        <h3 className="text-lg font-semibold tracking-tight text-fg">
          <Link to={card.href} className="hover:text-accent">
            {card.title}
          </Link>
        </h3>
        <span className="ml-auto shrink-0 rounded-full bg-subtle px-2 py-0.5 text-[11px] font-medium tabular-nums text-fg-subtle">
          {t("docs.guideCount", { count: card.pageCount })}
        </span>
      </div>
      {card.summary ? <p className="mt-2 text-sm leading-relaxed text-fg-muted">{card.summary}</p> : null}
      {card.featured.length ? (
        <ul className="mt-5 divide-y divide-line border-y border-line">
          {card.featured.map((f) => (
            <li key={f.href}>
              <Link
                to={f.href}
                className="group flex items-center justify-between gap-3 py-2.5 text-sm text-fg-soft transition-colors hover:text-accent"
              >
                {f.label}
                <ArrowRightIcon className="size-3.5 shrink-0 text-fg-faint transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      <Link
        to={card.href}
        className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-medium text-accent hover:text-accent-hover"
      >
        {t("docs.browseProduct", { product: card.title })}
        <span aria-hidden="true">→</span>
      </Link>
    </li>
  );
}

/** The API reference spans the grid: it serves every product. */
function ApiCard({ card }: { card: Card }) {
  const { t } = useI18n();
  return (
    <li className="card flex flex-col gap-5 p-6 transition-[border-color,box-shadow] hover:border-line-strong hover:shadow-card-hover md:col-span-2 md:flex-row md:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-fg text-canvas">
          <CodeGlyph className="size-5" />
        </span>
        <div className="min-w-0">
          <h3 className="text-lg font-semibold tracking-tight text-fg">
            <Link to={card.href} className="hover:text-accent">
              {card.title}
            </Link>
          </h3>
          {card.summary ? <p className="mt-1 text-sm leading-relaxed text-fg-muted">{card.summary}</p> : null}
        </div>
      </div>
      {card.featured.length ? (
        <ul className="flex flex-wrap gap-2 md:max-w-md md:justify-end">
          {card.featured.map((f) => (
            <li key={f.href}>
              <Link
                to={f.href}
                className="inline-flex rounded-full border border-line bg-surface-muted px-3 py-1 text-sm text-fg-soft transition-colors hover:border-line-strong hover:text-accent"
              >
                {f.label}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function ResourceLink({
  to,
  external,
  title,
  hint,
  icon,
}: {
  to: string;
  external?: boolean;
  title: string;
  hint: string;
  icon: ReactNode;
}) {
  const body = (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent">{icon}</span>
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 font-medium text-fg">
          {title}
          {external ? <ExternalLinkIcon className="size-3.5 text-fg-faint" /> : null}
        </span>
        <span className="mt-0.5 block text-sm text-fg-subtle">{hint}</span>
      </span>
    </>
  );
  const className = "card-interactive flex h-full items-start gap-3 p-4";
  return (
    <li>
      {external ? (
        <a href={to} target="_blank" rel="noreferrer noopener" className={className}>
          {body}
        </a>
      ) : (
        <Link to={to} className={className}>
          {body}
        </Link>
      )}
    </li>
  );
}

function Glyph({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="size-[18px]" aria-hidden="true">
      <path d={d} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function DocsIndex() {
  const { cards, locale } = useLoaderData<typeof loader>();
  const { t } = useI18n();
  const lp = (path: string) => withLocalePrefix(path, locale);

  const vCb = getDefaultVersionSlug("cookie-banner");
  const productCards = cards.filter((c) => c.slug !== "api");
  const apiCard = cards.find((c) => c.slug === "api");

  const debuggingHref = docHref(locale, "cookie-banner", vCb, "debugging");
  const faq = [
    { q: "docs.faqBannerQ", a: "docs.faqBannerA", link: "docs.faqBannerLink", href: `${debuggingHref}#${DEBUGGING_ANCHORS[locale].banner}` },
    { q: "docs.faqPersistQ", a: "docs.faqPersistA", link: "docs.faqPersistLink", href: `${debuggingHref}#${DEBUGGING_ANCHORS[locale].persist}` },
    { q: "docs.faqSpaQ", a: "docs.faqSpaA", link: "docs.faqSpaLink", href: docHref(locale, "cookie-banner", vCb, "javascript/spa-and-ssr") },
    { q: "docs.faqGcmQ", a: "docs.faqGcmA", link: "docs.faqGcmLink", href: docHref(locale, "cookie-banner", vCb, "google-consent-mode") },
    { q: "docs.faqHelpQ", a: "docs.faqHelpA", link: "docs.faqHelpLink", href: "https://help.intastellar.eu/" },
  ] as const;

  return (
    <div className="mx-auto max-w-6xl">
      <header className="max-w-3xl pt-4">
        <p className="eyebrow">{t("docs.hubEyebrow")}</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-fg sm:text-5xl">
          {t("docs.hubHeading")}
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-fg-muted">{t("docs.hubLead")}</p>

        {/* Looks like a field; opens the search overlay, which is where searching happens. */}
        <button
          type="button"
          onClick={() => requestOpenSearch()}
          aria-label={t("docs.hubSearchDocs")}
          className="mt-8 flex w-full max-w-2xl items-center gap-3 rounded-xl border border-line-strong bg-surface px-4 py-3.5 text-left shadow-card transition-[border-color,box-shadow] hover:border-accent/60 hover:shadow-card-hover focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <SearchIcon className="size-5 text-fg-subtle" />
          <span className="flex-1 truncate text-base text-fg-faint">{t("docs.searchPlaceholder")}</span>
          <ShortcutHint className="hidden rounded border border-line-strong bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] text-fg-muted sm:inline" />
        </button>
      </header>

      <section className="mt-16" aria-labelledby="docs-products">
        <h2 id="docs-products" className="text-xl font-semibold tracking-tight text-fg">
          {t("docs.allProducts")}
        </h2>
        <p className="mt-1 text-sm text-fg-subtle">{t("docs.allProductsHint")}</p>
        <ul className="mt-6 grid gap-5 md:grid-cols-2">
          {productCards.map((card) => (
            <ProductCard key={card.slug} card={card} />
          ))}
          {apiCard ? <ApiCard card={apiCard} /> : null}
        </ul>
      </section>

      <section
        className="mt-20 grid scroll-mt-24 gap-8 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-12"
        id="faq"
        aria-labelledby="docs-faq"
      >
        <div>
          <h2 id="docs-faq" className="text-xl font-semibold tracking-tight text-fg">
            {t("docs.faqHeading")}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-fg-subtle">{t("docs.faqHint")}</p>
          <a
            href="https://github.com/felixaschultz/intastellar-consents-banner/issues"
            target="_blank"
            rel="noreferrer noopener"
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:text-accent-hover"
          >
            {t("docs.faqHelpGithub")} <ExternalLinkIcon className="size-3.5" />
          </a>
        </div>
        <div className="card divide-y divide-line">
          {faq.map((item) => {
            const external = item.href.startsWith("http");
            return (
              <details key={item.q} className="group px-5 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium text-fg transition-colors hover:text-accent">
                  {t(item.q)}
                  <ChevronDownIcon className="size-4 shrink-0 text-fg-faint transition-transform group-open:rotate-180" />
                </summary>
                <div className="pb-5 text-sm leading-relaxed text-fg-muted">
                  <p>{t(item.a)}</p>
                  <p className="mt-3">
                    {external ? (
                      <a href={item.href} target="_blank" rel="noreferrer noopener" className="font-medium text-accent hover:text-accent-hover">
                        {t(item.link)} ↗
                      </a>
                    ) : (
                      <Link to={item.href} className="font-medium text-accent hover:text-accent-hover">
                        {t(item.link)} →
                      </Link>
                    )}
                  </p>
                </div>
              </details>
            );
          })}
        </div>
      </section>

      <section className="mt-20 mb-4" aria-labelledby="docs-resources">
        <h2 id="docs-resources" className="text-xl font-semibold tracking-tight text-fg">
          {t("docs.resourcesHeading")}
        </h2>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <ResourceLink
            to={lp("/changelog")}
            title={t("docs.hubChangelog")}
            hint={t("docs.changelogHint")}
            icon={<Glyph d="M12 7v5l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />}
          />
          <ResourceLink
            to={lp("/account/api-keys")}
            title={t("docs.hubApiKeys")}
            hint={t("docs.apiKeysHint")}
            icon={<Glyph d="M15 7a3 3 0 110 6 3 3 0 010-6zM12.5 11.5L4 20m3-3l2 2m-4-1l2 2" />}
          />
          <ResourceLink
            to={lp("/status")}
            title={t("docs.statusLabel")}
            hint={t("docs.statusHint")}
            icon={<Glyph d="M3 12h4l3-7 4 14 3-7h4" />}
          />
          <ResourceLink
            to="https://help.intastellar.eu/"
            external
            title={t("docs.helpCenterLabel")}
            hint={t("docs.helpCenterHint")}
            icon={<Glyph d="M9.1 9a3 3 0 015.8 1c0 2-3 3-3 3M12 17h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />}
          />
        </ul>
      </section>
    </div>
  );
}
