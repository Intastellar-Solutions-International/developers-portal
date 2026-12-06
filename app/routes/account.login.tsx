import { useEffect } from "react";
import { useLoaderData, useNavigate, useSearchParams } from "react-router";

import type { Route } from "./+types/account.login";
import { GitHubSignInCta } from "~/components/github-sign-in-cta";
import { CheckIcon } from "~/components/ui/icons";
import { isGitHubOAuthConfigured } from "~/lib/github-oauth.server";
import { translatePath } from "~/lib/i18n/messages";
import { stripLocalePrefix, withLocalePrefix } from "~/lib/i18n/localized-path";
import { docHref, getDefaultVersionSlug } from "~/lib/docs-versions";
import { Link } from "react-router";
import { resolveLocaleFromRequest } from "~/lib/i18n/resolve-locale.server";
import { isSafeInternalRedirect } from "~/lib/safe-redirect-path";
import { resolveMetaLocale } from "~/lib/seo";
import { useResolvedRootLoaderData } from "~/lib/use-resolved-root-loader-data";
import type { RootLoaderData } from "~/providers/intastellar-auth-provider";
import { useIntastellarAuth } from "~/providers/intastellar-auth-provider";
import { useI18n, useLocalizedHref } from "~/providers/i18n-provider";

export function meta({ matches, location }: Route.MetaArgs) {
  const locale = resolveMetaLocale(matches, location.pathname);
  return [{ title: translatePath(locale, "seo.accountLoginTitle") }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const locale = resolveLocaleFromRequest(request);
  return {
    githubOAuthConfigured: isGitHubOAuthConfigured(),
    /** From the request URL so SSR and dehydrated client match (avoids `Link` + `useLocalizedHref` client-only attrs). */
    legalTermsHref: withLocalePrefix("/legal/terms", locale),
    legalPrivacyHref: withLocalePrefix("/legal/privacy", locale),
  };
}

const GITHUB_ERROR_KEYS: Record<string, string> = {
  disabled: "account.loginGitHubErrorDisabled",
  denied: "account.loginGitHubErrorDenied",
  state: "account.loginGitHubErrorState",
  token: "account.loginGitHubErrorToken",
  user: "account.loginGitHubErrorUser",
  link_requires_login: "account.loginGitHubErrorLinkRequiresLogin",
  link_requires_mongo: "account.loginGitHubErrorLinkRequiresMongo",
};

export default function AccountLogin() {
  const { githubOAuthConfigured, legalTermsHref, legalPrivacyHref } =
    useLoaderData<typeof loader>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTarget = searchParams.get("redirect");
  const profileHref = useLocalizedHref("/account/profile");
  const { authReady, configured, isLoading, isSignedIn, signin, error } =
    useIntastellarAuth();
  const root = useResolvedRootLoaderData() as RootLoaderData | undefined;
  const { t, locale } = useI18n();

  const githubErrorCode = searchParams.get("github_error");
  const githubErrorMessage =
    githubErrorCode != null && githubErrorCode !== ""
      ? t(
          GITHUB_ERROR_KEYS[githubErrorCode] ?? "account.loginGitHubErrorUnknown",
        )
      : null;

  const githubStartHref = `/auth/github${
    redirectTarget && isSafeInternalRedirect(redirectTarget)
      ? `?redirect=${encodeURIComponent(redirectTarget)}`
      : ""
  }`;

  const hasPortalSession =
    Boolean(root?.portalAccount?.email?.trim()) ||
    Boolean(root?.portalAccount?.accountId?.trim());

  useEffect(() => {
    if (!authReady) return;
    /** GitHub (or prior Intastellar) may have minted a portal cookie without the Intastellar SDK session. */
    if (hasPortalSession) {
      if (isSafeInternalRedirect(redirectTarget)) {
        navigate(redirectTarget, { replace: true });
        return;
      }
      navigate(profileHref, { replace: true });
      return;
    }
    if (!configured || !isSignedIn) return;
    if (isSafeInternalRedirect(redirectTarget)) {
      navigate(redirectTarget, { replace: true });
      return;
    }
    navigate(profileHref, { replace: true });
  }, [
    authReady,
    configured,
    hasPortalSession,
    isSignedIn,
    navigate,
    profileHref,
    redirectTarget,
  ]);

  /** Coming from /account/api-keys: explain keys next to the sign-in card instead of a generic pitch. */
  const forApiKeys =
    isSafeInternalRedirect(redirectTarget) &&
    stripLocalePrefix(redirectTarget.split(/[?#]/)[0] ?? "").replace(/\/+$/, "") === "/account/api-keys";

  const features = forApiKeys
    ? [
        t("account.loginKeysPointUse"),
        t("account.loginKeysPointHost"),
        t("account.loginKeysPointHandle"),
        t("account.loginKeysPointRevoke"),
      ]
    : [
        t("account.loginFeatureKeys"),
        t("account.loginFeatureSaved"),
        t("account.loginFeatureLinked"),
      ];
  const partnerGuideHref = docHref(locale, "accounts-sign-in", getDefaultVersionSlug("accounts-sign-in"), "web/partner-sites");

  return (
    <div className="relative isolate overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(48rem_26rem_at_20%_0%,color-mix(in_srgb,var(--color-brand)_14%,transparent),transparent_70%)]"
      />
      <div className="mx-auto grid max-w-6xl content-start items-center gap-8 px-4 py-10 sm:gap-12 sm:py-14 lg:min-h-[calc(100dvh-3.75rem)] lg:grid-cols-[1fr_28rem] lg:content-center lg:gap-20 lg:py-16">
        {/* Pitch */}
        <div className="max-w-lg">
          <p className="eyebrow">
            {t(forApiKeys ? "account.loginKeysEyebrow" : "account.loginPanelEyebrow")}
          </p>
          <h1
            className={`mt-3 font-semibold tracking-[-0.025em] text-balance text-fg ${
              forApiKeys ? "text-3xl sm:text-4xl sm:leading-[1.12]" : "text-3xl sm:text-5xl sm:leading-[1.08]"
            }`}
          >
            {t(forApiKeys ? "account.loginKeysTitle" : "account.loginPanelTitle")}
          </h1>
          {/* The keys explainer is the point of this page, so it stays visible on small screens too. */}
          <ul className={`mt-8 space-y-4 ${forApiKeys ? "" : "hidden sm:block"}`}>
            {features.map((f) => (
              <li key={f} className="flex items-start gap-3 text-fg-muted">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                  <CheckIcon className="size-3.5" />
                </span>
                <span className="leading-relaxed">{f}</span>
              </li>
            ))}
          </ul>
          {forApiKeys ? (
            <Link
              to={partnerGuideHref}
              className="mt-6 inline-flex items-center gap-1 text-sm font-semibold text-accent hover:text-accent-hover"
            >
              {t("account.loginKeysGuide")} →
            </Link>
          ) : null}
        </div>

        {/* Auth card */}
        <section
          className="card w-full p-6 shadow-card-hover sm:p-8"
          aria-labelledby="login-heading"
        >
          <h2
            id="login-heading"
            className="text-xl font-semibold tracking-tight text-fg"
          >
            {t("account.loginHeading")}
          </h2>
          <p className="mt-1.5 text-sm text-fg-muted">{t("account.loginIntro")}</p>

          {githubErrorMessage ? (
            <p
              className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-100"
              role="alert"
            >
              {githubErrorMessage}
            </p>
          ) : null}

          {!authReady ? (
            <div className="mt-6 space-y-3" aria-busy="true" aria-label={t("account.loginAriaBusy")}>
              <div className="h-11 animate-pulse rounded-lg bg-subtle" />
              <div className="h-11 animate-pulse rounded-lg bg-subtle" />
            </div>
          ) : !configured ? (
            <p className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100">
              {t("account.loginSsoNotConfiguredLead")}{" "}
              <code className="rounded bg-amber-100/80 px-1 font-mono text-xs dark:bg-amber-900/60">
                VITE_INTASTELLAR_CLIENT_ID
              </code>{" "}
              {t("account.loginSsoNotConfiguredMid")}{" "}
              <code className="rounded bg-amber-100/80 px-1 font-mono text-xs dark:bg-amber-900/60">
                VITE_INTASTELLAR_APP_NAME
              </code>
              {t("account.loginSsoNotConfiguredTail")}
            </p>
          ) : (
            <div className="mt-6">
              {error ? (
                <p
                  className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-100"
                  role="alert"
                >
                  {error}
                </p>
              ) : null}
              <button
                type="button"
                disabled={isLoading}
                onClick={() => void signin()}
                className="btn-primary w-full py-2.5"
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white shadow-xs">
                  <img
                    src="https://www.intastellarsolutions.com/assets/logos/intastellar-new-planet.svg"
                    alt={t("account.loginIntastellarLogoAlt")}
                    width={18}
                    height={18}
                  />
                </span>
                {isLoading
                  ? t("account.loginCheckingSession")
                  : t("account.loginSignInIntastellar")}
              </button>
              {githubOAuthConfigured ? (
                <>
                  <div className="my-5 flex items-center gap-3 text-xs uppercase tracking-[0.12em] text-fg-faint">
                    <span className="h-px flex-1 bg-line" aria-hidden />
                    {t("account.loginDivider")}
                    <span className="h-px flex-1 bg-line" aria-hidden />
                  </div>
                  <GitHubSignInCta
                    action={githubStartHref}
                    label={t("account.loginGitHubSignIn")}
                    variant="login"
                  />
                  <p className="mt-3 text-xs leading-relaxed text-fg-subtle">
                    {t("account.loginGitHubHint")}
                  </p>
                </>
              ) : null}
            </div>
          )}

          <p className="mt-8 border-t border-line pt-5 text-xs leading-relaxed text-fg-subtle">
            {t("account.loginLegalPrefix")}{" "}
            <a href={legalTermsHref} className="font-medium text-fg-muted underline decoration-line-strong underline-offset-2 hover:text-accent">
              {t("account.loginLegalTermsLabel")}
            </a>{" "}
            {t("account.loginLegalBetween")}{" "}
            <a
              href={legalPrivacyHref}
              className="font-medium text-fg-muted underline decoration-line-strong underline-offset-2 hover:text-accent"
            >
              {t("account.loginLegalPrivacyLabel")}
            </a>
            {t("account.loginLegalSuffix")}
          </p>
        </section>
      </div>
    </div>
  );
}
