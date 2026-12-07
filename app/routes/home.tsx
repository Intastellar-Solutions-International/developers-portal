import type { Route } from "./+types/home";
import { Welcome } from "../welcome/welcome";
import { getLatestChangelogEntries } from "~/lib/changelog.server";
import { highlightCode } from "~/lib/highlight.server";
import { isLocale } from "~/lib/i18n/locale";
import { getLocaleFromPathname } from "~/lib/i18n/localized-path";
import { buildHomePageMeta } from "~/lib/seo";
import type { RootLoaderData } from "~/providers/intastellar-auth-provider";

/** Snippets mirror the quick starts (cookie-banner/quickstart, analytics/getting-started, accounts React SDK). */
const HERO_SNIPPETS = {
  consents: {
    lang: "html",
    code: `<script>
  window.INTA = {
    policy_link: "https://YOURDOMAIN.com/privacy-policy",
    settings: {
      rootDomain: "YOURDOMAIN.com",
      company: "Your company name",
    },
  };
</script>
<script src="https://cdn.intastellar.eu/uc.js"></script>`,
  },
  analytics: {
    lang: "html",
    code: `<script
  src="https://analytics.consentsmanagement.com/api/a"
  data-site="YOUR_SITE_KEY"
  async
  defer
></script>`,
  },
  accounts: {
    lang: "jsx",
    code: `// npm install @intastellar/signin-sdk-react
import { IntastellarButton } from "@intastellar/signin-sdk-react";

export function SignIn() {
  return (
    <IntastellarButton
      clientId="your-client-id"
      loginCallback={(account) => console.log(account)}
    />
  );
}`,
  },
} as const;

const TASK_SNIPPETS = {
  banner: { lang: "html", code: `<script src="https://cdn.intastellar.eu/uc.js"></script>` },
  track: { lang: "js", code: `window.inta.track('signup_complete', { value: 0 });` },
  signin: { lang: "jsx", code: `<IntastellarButton clientId="your-client-id" />` },
} as const;

async function highlightAll<K extends string>(
  snippets: Record<K, { lang: string; code: string }>,
): Promise<Record<K, { code: string; html: string }>> {
  const entries = await Promise.all(
    (Object.entries(snippets) as [K, { lang: string; code: string }][]).map(
      async ([id, s]) => [id, { code: s.code, html: await highlightCode(s.code, s.lang) }] as const,
    ),
  );
  return Object.fromEntries(entries) as Record<K, { code: string; html: string }>;
}

export async function loader(_: Route.LoaderArgs) {
  const [hero, tasks] = await Promise.all([highlightAll(HERO_SNIPPETS), highlightAll(TASK_SNIPPETS)]);
  return {
    hero,
    tasks,
    /** Not awaited: streamed so a slow GitHub API never delays the home page. */
    latest: getLatestChangelogEntries(3).catch(() => null),
  };
}

export type HomeLoaderData = Awaited<ReturnType<typeof loader>>;

export function meta({ location, matches }: Route.MetaArgs) {
  let root: RootLoaderData | undefined;
  for (const m of matches) {
    if (m?.id === "root") {
      root = (m.loaderData ?? m.data) as RootLoaderData;
      break;
    }
  }
  const locale =
    root != null && isLocale(root.locale)
      ? root.locale
      : getLocaleFromPathname(location.pathname);
  return buildHomePageMeta(location.pathname, locale);
}

export default function Home({ loaderData }: Route.ComponentProps) {
  return <Welcome data={loaderData} />;
}
