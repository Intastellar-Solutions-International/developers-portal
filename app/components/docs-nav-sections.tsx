import { NavLink } from "react-router";

import type { SidebarSection } from "~/lib/docs.server";
import { useI18n } from "~/providers/i18n-provider";

export type ExtraNavSection = {
  heading: string;
  items: { href: string; label: string; external?: boolean }[];
};

/** Product names come from i18n; unknown slugs fall back to the index page title, then a title-cased slug. */
const PRODUCT_NAME_KEYS: Record<string, string> = {
  "cookie-banner": "nav.intastellarConsents",
  analytics: "nav.intastellarAnalytics",
  "accounts-sign-in": "nav.intastellarAccounts",
  shield: "nav.intastellarShield",
  api: "nav.apiReference",
};

function formatProductTitle(slug: string) {
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** A rail per section, like the "On this page" list: the current page gets a brand-coloured bar. */
const linkClass = ({ isActive }: { isActive: boolean }) =>
  [
    "-ml-px block border-l-2 py-1.5 pl-3.5 pr-2 text-sm leading-snug transition-colors",
    isActive
      ? "border-brand font-medium text-fg"
      : "border-transparent text-fg-muted hover:border-line-strong hover:text-fg",
  ].join(" ");

const externalLinkClass =
  "-ml-px block border-l-2 border-transparent py-1.5 pl-3.5 pr-2 text-sm leading-snug text-fg-muted transition-colors hover:border-line-strong hover:text-fg";

const sectionHeadingClass = "mb-2 text-[13px] font-semibold text-fg";
const railClass = "border-l border-line";

export function DocsNavSections({
  product,
  productTitle,
  productRootHref,
  sections,
  extraSections,
  onNavigate,
  showProductTitle = true,
}: {
  product: string;
  /** From the product's index.mdx front matter */
  productTitle?: string;
  /** Versioned product root, e.g. /docs/cookie-banner/v1 */
  productRootHref: string;
  sections: SidebarSection[];
  extraSections?: ExtraNavSection[];
  onNavigate?: () => void;
  /** Off where a product switcher already names the product. */
  showProductTitle?: boolean;
}) {
  const { t } = useI18n();
  return (
    <>
      {showProductTitle ? (
        <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-fg">
          {PRODUCT_NAME_KEYS[product] ? t(PRODUCT_NAME_KEYS[product]) : productTitle ?? formatProductTitle(product)}
        </p>
      ) : null}
      <div className="space-y-7">
        {sections.map((section) => (
          <div key={section.heading}>
            <p className={sectionHeadingClass}>{section.heading}</p>
            <ul className={railClass}>
              {section.items.map((item) => (
                <li key={item.href}>
                  <NavLink
                    to={item.href}
                    className={linkClass}
                    end={item.href === productRootHref}
                    onClick={onNavigate}
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {extraSections?.map((section) => (
          <div key={section.heading}>
            <p className={sectionHeadingClass}>{section.heading}</p>
            <ul className={railClass}>
              {section.items.map((item) => (
                <li key={item.href}>
                  {item.external ? (
                    <a
                      href={item.href}
                      className={externalLinkClass}
                      target="_blank"
                      rel="noreferrer noopener"
                      onClick={onNavigate}
                    >
                      {item.label}
                      <span className="ml-1 text-xs opacity-70" aria-hidden>
                        ↗
                      </span>
                    </a>
                  ) : (
                    <NavLink
                      to={item.href}
                      className={linkClass}
                      onClick={onNavigate}
                    >
                      {item.label}
                    </NavLink>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </>
  );
}
