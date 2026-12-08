import { Link, redirect, useLoaderData } from "react-router";

import type { Route } from "./+types/account._index";
import { ArrowRightIcon } from "~/components/ui/icons";
import { listApiKeysForUser } from "~/lib/api-keys.server";
import { docHref, getDefaultVersionSlug } from "~/lib/docs-versions";
import type { Locale } from "~/lib/i18n/locale";
import { withLocalePrefix } from "~/lib/i18n/localized-path";
import { translatePath } from "~/lib/i18n/messages";
import { resolveLocaleFromRequest } from "~/lib/i18n/resolve-locale.server";
import { isMongoConfigured } from "~/lib/mongodb.server";
import { resolvePortalSessionForRequest } from "~/lib/portal-account.server";
import { publicAccountToResolved } from "~/lib/portal-user.server";
import { SHIELD_DOCS_PRODUCT, SHIELD_PRODUCT_NAME } from "~/lib/shield";
import {
  listOrganisations,
  listShieldSites,
  readIntastellarAccountToken,
} from "~/lib/shield.server";
import { getUserAccountById, type AuthProviderId } from "~/lib/user-accounts.server";
import { useI18n } from "~/providers/i18n-provider";

export function meta({ loaderData }: Route.MetaArgs) {
  return [{ title: translatePath(loaderData?.locale ?? "en", "accountOverview.metaTitle") }];
}

type ShieldSummary =
  | { state: "reauth" | "unavailable" | "no-orgs" }
  | { state: "sites"; count: number; organisation: string; organisationId: string }
  | { state: "orgs"; count: number };

async function loadShieldSummary(request: Request, email: string): Promise<ShieldSummary> {
  const token = readIntastellarAccountToken(request);
  if (!token) return { state: "reauth" };
  const orgs = await listOrganisations(token, email);
  if (!orgs.ok) return { state: orgs.status === 401 ? "reauth" : "unavailable" };
  if (orgs.data.length === 0) return { state: "no-orgs" };
  if (orgs.data.length > 1) return { state: "orgs", count: orgs.data.length };
  const org = orgs.data[0]!;
  const sites = await listShieldSites({ token, organisationId: org.id, email });
  if (!sites.ok) return { state: sites.status === 401 ? "reauth" : "unavailable" };
  return { state: "sites", count: sites.data.length, organisation: org.name, organisationId: org.id };
}

export async function loader({ request }: Route.LoaderArgs) {
  const locale: Locale = resolveLocaleFromRequest(request);
  const { account } = await resolvePortalSessionForRequest(request);
  const user = publicAccountToResolved(account);
  if (!user || !account) {
    throw redirect(withLocalePrefix("/account/login", locale));
  }
  const mongo = isMongoConfigured();
  const [keys, doc, shield] = await Promise.all([
    mongo ? listApiKeysForUser(user.accountId, user.email) : Promise.resolve(null),
    mongo && user.accountId ? getUserAccountById(user.accountId) : Promise.resolve(null),
    loadShieldSummary(request, user.email),
  ]);
  const providers = [...new Set((doc?.identities ?? []).map((i) => i.provider))] as AuthProviderId[];
  return {
    locale,
    displayName: account.displayName,
    email: user.email,
    avatarUrl: account.avatarUrl ?? null,
    providers,
    apiKeyCount: keys ? keys.length : null,
    savedDocCount: doc ? (doc.savedDocumentation ?? []).length : null,
    shield,
  };
}

function StatCard({
  title,
  value,
  caption,
  href,
  cta,
}: {
  title: string;
  value: string;
  caption: string;
  href: string;
  cta: string;
}) {
  return (
    <Link
      to={href}
      className="group flex flex-col rounded-xl border border-line bg-surface p-5 transition-colors hover:border-line-strong hover:bg-surface-muted"
    >
      <span className="text-xs font-semibold uppercase tracking-[0.12em] text-fg-subtle">{title}</span>
      <span className="mt-3 text-3xl font-semibold tracking-tight text-fg">{value}</span>
      <span className="mt-1 text-sm text-fg-muted">{caption}</span>
      <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-accent group-hover:text-accent-hover">
        {cta}
        <ArrowRightIcon className="h-4 w-4" />
      </span>
    </Link>
  );
}

export default function AccountOverview() {
  const { displayName, email, avatarUrl, providers, apiKeyCount, savedDocCount, shield } =
    useLoaderData<typeof loader>();
  const { t, locale } = useI18n();
  const lp = (path: string) => withLocalePrefix(path, locale);
  const tp = (key: string, vars?: Record<string, string | number>) =>
    t(key, { product: SHIELD_PRODUCT_NAME, ...vars });

  const shieldHref =
    shield.state === "sites" ? `${lp("/account/shield")}?org=${encodeURIComponent(shield.organisationId)}` : lp("/account/shield");
  const shieldCard =
    shield.state === "sites"
      ? { value: String(shield.count), caption: t("accountOverview.shieldSitesIn", { organisation: shield.organisation }) }
      : shield.state === "orgs"
        ? { value: String(shield.count), caption: t("accountOverview.shieldOrganisations") }
        : shield.state === "reauth"
          ? { value: "—", caption: t("accountOverview.shieldReauth") }
          : shield.state === "no-orgs"
            ? { value: "—", caption: t("accountOverview.shieldNoOrgs") }
            : { value: "—", caption: t("accountOverview.shieldUnavailable") };

  const quickLinks = [
    {
      label: tp("accountOverview.linkShieldDocs"),
      href: docHref(locale, SHIELD_DOCS_PRODUCT, getDefaultVersionSlug(SHIELD_DOCS_PRODUCT), "getting-started"),
    },
    {
      label: t("accountOverview.linkSignInDocs"),
      href: docHref(locale, "accounts-sign-in", getDefaultVersionSlug("accounts-sign-in"), "web/integrating-react-and-javascript"),
    },
    { label: t("nav.apiReference"), href: docHref(locale, "api", getDefaultVersionSlug("api")) },
    { label: t("accountOverview.linkStatus"), href: lp("/status") },
    { label: t("nav.changelog"), href: lp("/changelog") },
  ];

  const providerLabel: Record<AuthProviderId, string> = {
    intastellar: "Intastellar",
    github: "GitHub",
  };

  return (
    <div className="space-y-8">
      <section className="card flex flex-wrap items-center gap-4 p-6">
        {avatarUrl ? (
          <img src={avatarUrl} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" referrerPolicy="no-referrer" />
        ) : (
          <span
            aria-hidden
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xl font-semibold text-accent"
          >
            {(displayName || email).charAt(0).toUpperCase()}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-fg-subtle">
            {t("accountOverview.signedInAs")}
          </p>
          <p className="truncate text-lg font-medium text-fg">{displayName || email}</p>
          <p className="truncate text-sm text-fg-muted">{email}</p>
        </div>
        {providers.length > 0 ? (
          <p className="text-sm text-fg-muted">
            {t("accountOverview.linkedLogins")}{" "}
            <span className="font-medium text-fg">{providers.map((p) => providerLabel[p]).join(" · ")}</span>
          </p>
        ) : null}
        <Link to={lp("/account/profile")} className="btn-secondary px-3 py-1.5 font-medium text-fg-soft">
          {t("accountOverview.editProfile")}
        </Link>
      </section>

      <section aria-labelledby="account-overview-tools">
        <h2 id="account-overview-tools" className="sr-only">
          {t("accountOverview.toolsHeading")}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard
            title={t("nav.apiKeys")}
            value={apiKeyCount == null ? "—" : String(apiKeyCount)}
            caption={apiKeyCount == null ? t("accountOverview.unavailable") : t("accountOverview.apiKeysCaption")}
            href={lp("/account/api-keys")}
            cta={t("accountOverview.manage")}
          />
          <StatCard
            title={SHIELD_PRODUCT_NAME}
            value={shieldCard.value}
            caption={shieldCard.caption}
            href={shieldHref}
            cta={t("accountOverview.manage")}
          />
          <StatCard
            title={t("accountOverview.savedDocs")}
            value={savedDocCount == null ? "—" : String(savedDocCount)}
            caption={savedDocCount == null ? t("accountOverview.unavailable") : t("accountOverview.savedDocsCaption")}
            href={lp("/account/profile")}
            cta={t("accountOverview.view")}
          />
        </div>
      </section>

      <section className="card p-6" aria-labelledby="account-overview-links">
        <h2 id="account-overview-links" className="text-lg font-medium text-fg">
          {t("accountOverview.quickLinks")}
        </h2>
        <ul className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {quickLinks.map((l) => (
            <li key={l.href}>
              <Link
                to={l.href}
                className="inline-flex items-center gap-1 text-sm font-medium text-accent underline-offset-2 hover:text-accent-hover hover:underline"
              >
                {l.label}
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
