import { Link, data, useLoaderData } from "react-router";

import type { Route } from "./+types/docs._index";
import { listProducts } from "~/lib/docs.server";
import { docHref, getDefaultVersionSlug } from "~/lib/docs-versions";
import { withLocalePrefix } from "~/lib/i18n/localized-path";
import { resolveLocaleFromRequest } from "~/lib/i18n/resolve-locale.server";
import { requestOpenSearch } from "~/lib/search-overlay-context";
import { buildDocsHubMeta, resolveMetaLocale } from "~/lib/seo";
import type { Locale } from "~/lib/i18n/locale";
import { translatePath } from "~/lib/i18n/messages";
import { useI18n } from "~/providers/i18n-provider";
import { ChevronDownIcon, SearchIcon } from "~/components/ui/icons";
import { ShortcutHint } from "~/components/shortcut-hint";

export async function loader({ request }: Route.LoaderArgs) {
  const locale = resolveLocaleFromRequest(request);
  const products = await listProducts(locale);
  if (products.length === 0) {
    throw data("No documentation published yet.", { status: 404 });
  }
  return { products, locale };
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

export default function DocsIndex() {
  const { products, locale } = useLoaderData<typeof loader>();
  const { t } = useI18n();
  const lp = (path: string) => withLocalePrefix(path, locale);

  const vCb = getDefaultVersionSlug("cookie-banner");
  const vAcc = getDefaultVersionSlug("accounts-sign-in");

  const vAna = getDefaultVersionSlug("analytics");
  const vApi = getDefaultVersionSlug("api");

  /** Ordered by product; pairs render side by side on wide screens. */
  const quickLinks = [
    { labelKey: "docs.ql1Label", hintKey: "docs.ql1Hint", href: docHref(locale, "cookie-banner", vCb, "javascript/getting-started") },
    { labelKey: "docs.ql8Label", hintKey: "docs.ql8Hint", href: docHref(locale, "cookie-banner", vCb, "frameworks/nextjs") },
    { labelKey: "docs.ql9Label", hintKey: "docs.ql9Hint", href: docHref(locale, "cookie-banner", vCb, "google-tag-manager") },
    { labelKey: "docs.ql10Label", hintKey: "docs.ql10Hint", href: docHref(locale, "cookie-banner", vCb, "shopify") },
    { labelKey: "docs.ql2Label", hintKey: "docs.ql2Hint", href: docHref(locale, "cookie-banner", vCb, "wordpress/getting-started") },
    { labelKey: "docs.ql7Label", hintKey: "docs.ql7Hint", href: docHref(locale, "analytics", vAna, "getting-started") },
    { labelKey: "docs.ql3Label", hintKey: "docs.ql3Hint", href: docHref(locale, "accounts-sign-in", vAcc, "web/integrating-react-and-javascript") },
    { labelKey: "docs.ql11Label", hintKey: "docs.ql11Hint", href: docHref(locale, "accounts-sign-in", vAcc, "web/partner-sites") },
    { labelKey: "docs.ql4Label", hintKey: "docs.ql4Hint", href: docHref(locale, "accounts-sign-in", vAcc, "web/plain-html-css-js") },
    { labelKey: "docs.ql12Label", hintKey: "docs.ql12Hint", href: docHref(locale, "api", vApi) },
  ] as const;

  const debuggingHref = docHref(locale, "cookie-banner", vCb, "debugging");
  const faq = [
    { q: "docs.faqBannerQ", a: "docs.faqBannerA", link: "docs.faqBannerLink", href: `${debuggingHref}#${DEBUGGING_ANCHORS[locale].banner}` },
    { q: "docs.faqPersistQ", a: "docs.faqPersistA", link: "docs.faqPersistLink", href: `${debuggingHref}#${DEBUGGING_ANCHORS[locale].persist}` },
    { q: "docs.faqSpaQ", a: "docs.faqSpaA", link: "docs.faqSpaLink", href: docHref(locale, "cookie-banner", vCb, "javascript/spa-and-ssr") },
    { q: "docs.faqGcmQ", a: "docs.faqGcmA", link: "docs.faqGcmLink", href: docHref(locale, "cookie-banner", vCb, "google-consent-mode") },
    { q: "docs.faqHelpQ", a: "docs.faqHelpA", link: "docs.faqHelpLink", href: "https://support.intastellarsolutions.com/gdpr-cookiebanner/faq" },
  ] as const;

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-accent">
        {t("docs.hubEyebrow")}
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-fg sm:text-4xl">
        {t("docs.hubHeading")}
      </h1>
      <p className="mt-4 max-w-2xl text-base leading-relaxed text-fg-muted">
        {t("docs.hubLead")}
      </p>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => requestOpenSearch()}
          className="btn-secondary px-4 py-2.5 font-medium"
        >
          <SearchIcon className="text-fg-subtle" />
          {t("docs.hubSearchDocs")}
          <ShortcutHint className="ml-1 hidden rounded border border-line-strong bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-fg-muted sm:inline" />
        </button>
        <Link
          to={lp("/changelog")}
          className="rounded-lg border border-transparent px-4 py-2.5 text-sm font-medium text-fg-muted transition-colors hover:border-line hover:bg-surface-muted hover:text-accent"
        >
          {t("docs.hubChangelog")}
        </Link>
        <Link
          to={lp("/account/api-keys")}
          className="rounded-lg border border-transparent px-4 py-2.5 text-sm font-medium text-fg-muted transition-colors hover:border-line hover:bg-surface-muted hover:text-accent"
        >
          {t("docs.hubApiKeys")}
        </Link>
      </div>

      <section className="mt-14" aria-labelledby="docs-quick-start">
        <h2
          id="docs-quick-start"
          className="text-lg font-semibold text-fg"
        >
          {t("docs.popularGuides")}
        </h2>
        <p className="mt-1 text-sm text-fg-subtle">
          {t("docs.popularGuidesHint")}
        </p>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {quickLinks.map((item) => (
            <li key={item.href}>
              <Link
                to={item.href}
                className="card-interactive block h-full p-4"
              >
                <span className="font-medium text-fg">
                  {t(item.labelKey)}
                </span>
                <span className="mt-1 block text-sm text-fg-subtle">
                  {t(item.hintKey)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-14" aria-labelledby="docs-products">
        <h2
          id="docs-products"
          className="text-lg font-semibold text-fg"
        >
          {t("docs.allProducts")}
        </h2>
        <p className="mt-1 text-sm text-fg-subtle">
          {t("docs.allProductsHint")}
        </p>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {products.map((p) => (
            <li key={p.slug}>
              <Link
                to={docHref(locale, p.slug, getDefaultVersionSlug(p.slug))}
                className="card-interactive block h-full p-5"
              >
                <h3 className="text-lg font-semibold tracking-tight text-fg">
                  {p.title}
                </h3>
                {p.cardSummary ? (
                  <p className="mt-2 text-sm text-fg-muted">
                    {p.cardSummary}
                  </p>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-14 scroll-mt-24" id="faq" aria-labelledby="docs-faq">
        <h2 id="docs-faq" className="text-lg font-semibold text-fg">
          {t("docs.faqHeading")}
        </h2>
        <p className="mt-1 text-sm text-fg-subtle">{t("docs.faqHint")}</p>
        <div className="card mt-6 divide-y divide-line">
          {faq.map((item) => {
            const external = item.href.startsWith("http");
            return (
              <details key={item.q} className="group px-5 py-1 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-md py-3.5 font-medium text-fg">
                  {t(item.q)}
                  <ChevronDownIcon className="size-4 shrink-0 text-fg-faint transition-transform group-open:rotate-180" />
                </summary>
                <div className="pb-4 text-sm leading-relaxed text-fg-muted">
                  <p>{t(item.a)}</p>
                  <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
                    {external ? (
                      <a href={item.href} target="_blank" rel="noreferrer noopener" className="font-medium text-accent hover:text-accent-hover">
                        {t(item.link)} ↗
                      </a>
                    ) : (
                      <Link to={item.href} className="font-medium text-accent hover:text-accent-hover">
                        {t(item.link)} →
                      </Link>
                    )}
                    {item.q === "docs.faqHelpQ" ? (
                      <a
                        href="https://github.com/felixaschultz/intastellar-cookie-solutions/issues"
                        target="_blank"
                        rel="noreferrer noopener"
                        className="font-medium text-accent hover:text-accent-hover"
                      >
                        {t("docs.faqHelpGithub")} ↗
                      </a>
                    ) : null}
                  </p>
                </div>
              </details>
            );
          })}
        </div>
      </section>
    </div>
  );
}
