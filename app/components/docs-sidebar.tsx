import type { SidebarSection } from "~/lib/docs.server";

import { DocsVersionSwitcher } from "~/components/docs-version-switcher";
import {
  DocsNavSections,
  type ExtraNavSection,
} from "~/components/docs-nav-sections";

export function DocsSidebar({
  product,
  productTitle,
  productRootHref,
  sections,
  extraSections,
}: {
  product: string;
  productTitle?: string;
  productRootHref: string;
  sections: SidebarSection[];
  extraSections?: ExtraNavSection[];
}) {
  return (
    <aside className="hidden w-52 shrink-0 lg:block xl:w-60">
      <nav className="sticky top-20 max-h-[calc(100dvh-6rem)] space-y-6 overflow-y-auto overscroll-contain border-r border-line pb-8 pr-4 [scrollbar-width:thin]" aria-label="Documentation">
        <div className="flex justify-end">
          <DocsVersionSwitcher product={product} />
        </div>
        <DocsNavSections
          product={product}
          productTitle={productTitle}
          productRootHref={productRootHref}
          sections={sections}
          extraSections={extraSections}
        />
      </nav>
    </aside>
  );
}
