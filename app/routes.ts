import {
  type RouteConfig,
  type RouteConfigEntry,
  index,
  layout,
  prefix,
  route,
} from "@react-router/dev/routes";

/** Duplicate localized trees need unique route ids (same `.tsx` module path). */
function suffixRouteIds(
  entries: RouteConfigEntry[],
  suffix: string,
): RouteConfigEntry[] {
  return entries.map((entry) => {
    const inferred =
      entry.id ??
      entry.file
        .replace(/\\/g, "/")
        .replace(/^.*\/routes\//, "routes/")
        .replace(/\.tsx$/, "");
    return {
      ...entry,
      id: `${inferred}__${suffix}`,
      children: entry.children?.length
        ? suffixRouteIds(entry.children, suffix)
        : undefined,
    };
  });
}

/** Non-localized URLs (APIs, crawlers, assets). */
const systemRoutes: RouteConfigEntry[] = [
  route("robots.txt", "routes/robots-txt.tsx"),
  route("sitemap.xml", "routes/sitemap-xml.tsx"),
  route("internal/status-ops", "routes/internal.status-ops.tsx", [
    index("routes/internal.status-ops._index.tsx"),
    route("incidents", "routes/internal.status-ops.incidents.tsx"),
    route("incidents/new", "routes/internal.status-ops.incidents.new.tsx"),
    route("incidents/:id", "routes/internal.status-ops.incidents.$id.tsx"),
    route("incidents/:id/report", "routes/internal.status-ops.incidents.$id.report.tsx"),
    route("reports/new", "routes/internal.status-ops.reports.new.tsx"),
    route("maintenance", "routes/internal.status-ops.maintenance.tsx"),
    route("maintenance/new", "routes/internal.status-ops.maintenance.new.tsx"),
    route("monitors", "routes/internal.status-ops.monitors.tsx"),
    route("monitors/new", "routes/internal.status-ops.monitors.new.tsx"),
    route("monitors/:id", "routes/internal.status-ops.monitors.$id.tsx"),
  ]),
  route("api/status/cron", "routes/api.status.cron.tsx"),
  route("api/status.json", "routes/api.status.json.tsx"),
  route("api/status/feed.xml", "routes/api.status.feed.tsx"),
  route("api/status/subscribe", "routes/api.status.subscribe.tsx"),
  route("api/status/notify/verify", "routes/api.status.notify.verify.tsx"),
  route("api/status/notify/unsubscribe", "routes/api.status.notify.unsubscribe.tsx"),
  route("api/status/uptime", "routes/api.status.uptime.tsx"),
  route("api/status/uptime/badge", "routes/api.status.uptime-badge.tsx"),
  route("api/indexnow/publish", "routes/api.indexnow.publish.tsx"),
  route("api/shield/secret", "routes/api.shield.secret.tsx"),
  /** Share images for doc pages (`/og/<page path>.png`). */
  route("og/*", "routes/og.$.tsx"),
  route(
    ".well-known/indexnow/:indexnowWellKey",
    "routes/indexnow-well-known.tsx",
  ),
  /** GitHub OAuth — non-localized paths so a single callback URL works for all locales. */
  route("auth/github/callback", "routes/auth.github.callback.tsx"),
  route("auth/github", "routes/auth.github.tsx"),
  /** Must stay last in system routes: single dynamic segment (only matches e.g. `/your-key.txt`). */
  route(":indexnowKey", "routes/indexnow-key.tsx"),
];

/** User-facing routes mirrored under `/de`, `/da`, `/fr`, `/nl`, `/pt-br` for SEO (English stays unprefixed). */
const localizedAppRoutes: RouteConfigEntry[] = [
  index("routes/home.tsx"),
  route("search", "routes/search.tsx"),
  ...prefix("auth", [
    route("logout", "routes/auth.logout.tsx"),
    route("session", "routes/auth.session.tsx"),
  ]),
  route("changelog", "routes/changelog.tsx"),
  route("status", "routes/status.tsx"),
  ...prefix("consents", [
    route("changelog", "routes/consents.changelog.tsx"),
  ]),
  route("legal", "routes/legal.tsx", [
    index("routes/legal._index.tsx"),
    route("privacy", "routes/legal.privacy.tsx"),
    route("terms", "routes/legal.terms.tsx"),
  ]),
  ...prefix("docs", [
    /** Old Consents docs URLs (/docs/cookie-banner/…): 301 to /docs/consents/…. Matches before `:product`. */
    route("cookie-banner/*", "routes/docs.legacy-cookie-banner.tsx"),
    layout("routes/docs.layout.tsx", [
      index("routes/docs._index.tsx"),
      route(":product", "routes/docs.$product.tsx", [
        index("routes/docs.$product._index.tsx"),
        route("*", "routes/docs.$product.$.tsx"),
      ]),
    ]),
  ]),
  route("account", "routes/account.layout.tsx", [
    index("routes/account._index.tsx"),
    route("login", "routes/account.login.tsx"),
    route("profile", "routes/account.profile.tsx"),
    route("api-keys", "routes/account.api-keys.tsx"),
    route("shield", "routes/account.shield.tsx"),
  ]),
  route("*", "routes/$.tsx"),
];

export default [
  ...systemRoutes,
  ...localizedAppRoutes,
  ...prefix("de", suffixRouteIds(localizedAppRoutes, "de")),
  ...prefix("da", suffixRouteIds(localizedAppRoutes, "da")),
  ...prefix("fr", suffixRouteIds(localizedAppRoutes, "fr")),
  ...prefix("nl", suffixRouteIds(localizedAppRoutes, "nl")),
  ...prefix("pt-br", suffixRouteIds(localizedAppRoutes, "pt-br")),
] satisfies RouteConfig;
