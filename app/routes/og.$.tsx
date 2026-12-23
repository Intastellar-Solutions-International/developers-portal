import type { Route } from "./+types/og.$";
import { loadDocCard } from "~/lib/docs.server";
import { parseDocSplat } from "~/lib/docs-versions";
import { getLocaleFromPathname, stripLocalePrefix } from "~/lib/i18n/localized-path";
import { translatePath } from "~/lib/i18n/messages";
import { renderDocOgImage, type DocOgInput } from "~/lib/og-image.server";

/**
 * Share images for docs: `/og/<page path>.png`, e.g. `/og/de/docs/cookie-banner/v1/quickstart.png`.
 * Rendered on demand and cached by the CDN; doc pages add `?v=<last updated>` so edits show up.
 */
export async function loader({ params }: Route.LoaderArgs) {
  const raw = `/${params["*"] ?? ""}`;
  if (!raw.endsWith(".png")) return new Response("Not found", { status: 404 });
  const pagePath = raw.slice(0, -".png".length);
  const locale = getLocaleFromPathname(pagePath);
  const bare = stripLocalePrefix(pagePath);
  const label = translatePath(locale, "docs.breadcrumbDocumentation");

  let input: DocOgInput | null = null;
  if (bare === "/docs") {
    input = {
      product: "",
      productTitle: "Intastellar Developers",
      section: "",
      title: translatePath(locale, "docs.hubHeading"),
      description: translatePath(locale, "docs.hubLead"),
      label,
    };
  } else {
    const m = bare.match(/^\/docs\/([a-z0-9-]+)\/(.+)$/);
    if (m) {
      const product = m[1]!;
      const parsed = parseDocSplat(product, m[2]!, locale);
      if (!("redirect" in parsed)) {
        const card = await loadDocCard(product, parsed.docPath, locale);
        if (card) input = { product, ...card, label };
      }
    }
  }
  if (!input) return new Response("Not found", { status: 404 });

  const png = await renderDocOgImage(input);
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Length": String(png.length),
      // Browsers a day, the CDN a week; the ?v= on doc pages changes when the page does.
      "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
    },
  });
}
