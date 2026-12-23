import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { useLocation } from "react-router";

import type { SidebarSection } from "~/lib/docs.server";
import { useI18n } from "~/providers/i18n-provider";

import {
  DocsNavSections,
  type ExtraNavSection,
} from "~/components/docs-nav-sections";
import {
  DocsProductSwitcher,
  type DocsProductOption,
} from "~/components/docs-product-switcher";
import { CloseIcon, MenuIcon } from "~/components/ui/icons";

export function DocsMobileNav({
  product,
  productTitle,
  productRootHref,
  products,
  sections,
  extraSections,
  end,
}: {
  product: string;
  productTitle?: string;
  productRootHref: string;
  products: DocsProductOption[];
  sections: SidebarSection[];
  extraSections?: ExtraNavSection[];
  /** Shown on the right of the mobile top bar (e.g. version switcher). */
  end?: ReactNode;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const titleId = `inta-docs-mnav-${product.replace(/[^a-z0-9-]/gi, "-")}`;

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <div className="lg:hidden">
      <div className="-mx-4 mb-6 flex items-center justify-between gap-3 border-b border-line px-4 pb-4">
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm font-medium text-fg-soft shadow-sm transition-colors hover:border-brand/50 hover:text-accent"
          aria-expanded={open}
          aria-controls={titleId}
          onClick={() => setOpen(true)}
        >
          <MenuIcon className="size-5 text-fg-subtle" />
          {t("docs.browseDocs")}
        </button>
        {end ? <div className="shrink-0">{end}</div> : null}
      </div>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex justify-start bg-black/50"
          role="presentation"
          onClick={() => setOpen(false)}
        >
          <div
            id={titleId}
            role="dialog"
            aria-modal="true"
            aria-label={t("docs.menuAria")}
            className="flex h-full w-[min(20rem,88vw)] flex-col border-r border-line bg-surface-muted shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="text-sm font-semibold text-fg">
                {t("docs.breadcrumbDocumentation")}
              </p>
              <button
                type="button"
                className="rounded-md p-2 text-fg-subtle hover:bg-subtle hover:text-fg-soft"
                aria-label={t("nav.closeMenu")}
                onClick={() => setOpen(false)}
              >
                <CloseIcon className="size-5" />
              </button>
            </div>
            <nav
              className="flex-1 overflow-y-auto p-4"
              aria-label={t("docs.breadcrumbDocumentation")}
            >
              <div className="mb-6">
                <DocsProductSwitcher current={product} products={products} />
              </div>
              <DocsNavSections
                product={product}
                productTitle={productTitle}
                productRootHref={productRootHref}
                sections={sections}
                extraSections={extraSections}
                onNavigate={() => setOpen(false)}
                showProductTitle={false}
              />
            </nav>
          </div>
        </div>
      ) : null}
    </div>
  );
}

