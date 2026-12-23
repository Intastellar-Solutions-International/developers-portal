import type { SidebarSection } from "~/lib/docs.server";

import { DocsVersionSwitcher } from "~/components/docs-version-switcher";
import {
  DocsNavSections,
  type ExtraNavSection,
} from "~/components/docs-nav-sections";
import {
  DocsProductSwitcher,
  type DocsProductOption,
} from "~/components/docs-product-switcher";

export function DocsSidebar({
  product,
  productTitle,
  productRootHref,
  products,
  sections,
  extraSections,
}: {
  product: string;
  productTitle?: string;
  productRootHref: string;
  products: DocsProductOption[];
  sections: SidebarSection[];
  extraSections?: ExtraNavSection[];
}) {
  return (
    <aside className="hidden w-56 shrink-0 lg:block xl:w-64">
      <nav
        className="sticky top-20 flex max-h-[calc(100dvh-6rem)] flex-col border-r border-line pr-5"
        aria-label="Documentation"
      >
        <div className="space-y-3 pb-5">
          <DocsProductSwitcher current={product} products={products} />
          <DocsVersionSwitcher product={product} />
        </div>
        <div className="-mr-5 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-5 pb-8 [scrollbar-width:thin]">
          <DocsNavSections
            product={product}
            productTitle={productTitle}
            productRootHref={productRootHref}
            sections={sections}
            extraSections={extraSections}
            showProductTitle={false}
          />
        </div>
      </nav>
    </aside>
  );
}
