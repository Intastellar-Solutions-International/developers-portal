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
  api: "nav.apiReference",
};

function formatProductTitle(slug: string) {
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

const linkClass = ({ isActive }: { isActive: boolean }) =>
  [
    "block rounded-md px-2 py-1.5 text-sm transition-colors",
    isActive
      ? "bg-accent-soft font-medium text-accent"
      : "text-fg-muted hover:bg-subtle hover:text-fg",
  ].join(" ");

const externalLinkClass =
  "block rounded-md px-2 py-1.5 text-sm text-fg-muted transition-colors hover:bg-subtle hover:text-fg";

export function DocsNavSections({
  product,
  productTitle,
  productRootHref,
  sections,
  extraSections,
  onNavigate,
}: {
  product: string;
  /** From the product's index.mdx front matter */
  productTitle?: string;
  /** Versioned product root, e.g. /docs/cookie-banner/v1 */
  productRootHref: string;
  sections: SidebarSection[];
  extraSections?: ExtraNavSection[];
  onNavigate?: () => void;
}) {
  const { t } = useI18n();
  return (
    <>
      <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-fg">
        {PRODUCT_NAME_KEYS[product] ? t(PRODUCT_NAME_KEYS[product]) : productTitle ?? formatProductTitle(product)}
      </p>
      <div className="space-y-6">
        {sections.map((section) => (
          <div key={section.heading}>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-fg">
              {section.heading}
            </p>
            <ul className="space-y-0.5">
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
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-fg">
              {section.heading}
            </p>
            <ul className="space-y-0.5">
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
