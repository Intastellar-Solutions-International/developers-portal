import { data, Outlet, useLoaderData } from "react-router";

import type { Route } from "./+types/docs.$product";
import {
  DocTableOfContents,
  DocTableOfContentsMobile,
} from "~/components/doc-table-of-contents";
import { DocsMobileNav } from "~/components/docs-mobile-nav";
import { DocsSidebar } from "~/components/docs-sidebar";
import { DocsVersionSwitcher } from "~/components/docs-version-switcher";
import { DOCS_PRODUCT_MARK } from "~/components/docs-product-switcher";
import type { ExtraNavSection } from "~/components/docs-nav-sections";
import {
  getSidebar,
  listProducts,
  resolveSidebarVersion,
} from "~/lib/docs.server";
import { docHref, getDefaultVersionSlug } from "~/lib/docs-versions";
import { resolveLocaleFromRequest } from "~/lib/i18n/resolve-locale.server";
import { useI18n } from "~/providers/i18n-provider";

export async function loader({ params, request }: Route.LoaderArgs) {
  const locale = resolveLocaleFromRequest(request);
  const product = params.product;
  const products = await listProducts(locale);
  const productSummary = products.find((p) => p.slug === product);
  if (!product || !productSummary) {
    throw data("Product not found", { status: 404 });
  }
  const pathname = new URL(request.url).pathname;
  const version = resolveSidebarVersion(product, pathname);
  const sidebar = await getSidebar(product, version, locale);
  const productRootHref = docHref(locale, product, version);
  const productOptions = products.map((p) => ({
    slug: p.slug,
    title: p.title,
    href: docHref(locale, p.slug, getDefaultVersionSlug(p.slug)),
    mark: DOCS_PRODUCT_MARK[p.slug],
  }));
  return { product, productTitle: productSummary.title, sidebar, productRootHref, productOptions };
}

export default function DocsProductLayout() {
  const { product, productTitle, sidebar, productRootHref, productOptions } = useLoaderData<typeof loader>();
  const { t, locale } = useI18n();

  const extraSections: ExtraNavSection[] | undefined =
    product === "accounts-sign-in"
      ? undefined
      : [
          {
            heading: t("docs.relatedHeading"),
            items: [
              {
                href: docHref(
                  locale,
                  "accounts-sign-in",
                  getDefaultVersionSlug("accounts-sign-in"),
                ),
                label: t("docs.relatedAccountsSignIn"),
              },
            ],
          },
        ];

  return (
    <div className="flex flex-col gap-8 lg:flex-row lg:gap-10 xl:gap-12">
      <DocsSidebar
        product={product}
        productTitle={productTitle}
        productRootHref={productRootHref}
        products={productOptions}
        sections={sidebar}
        extraSections={extraSections}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-10 lg:flex-row lg:gap-8 xl:gap-12">
        <div className="flex min-w-0 flex-1 flex-col">
          <DocsMobileNav
            product={product}
            productTitle={productTitle}
            productRootHref={productRootHref}
            products={productOptions}
            sections={sidebar}
            extraSections={extraSections}
            end={<DocsVersionSwitcher product={product} />}
          />
          <DocTableOfContentsMobile />
          <Outlet />
        </div>
        <DocTableOfContents />
      </div>
    </div>
  );
}
