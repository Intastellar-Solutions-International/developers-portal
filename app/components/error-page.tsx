import { useEffect, useState } from "react";
import { Link, isRouteErrorResponse } from "react-router";

import { ArrowRightIcon, SearchIcon } from "~/components/ui/icons";
import { requestOpenSearch } from "~/lib/search-overlay-context";
import { useI18n, useLocalizedHref } from "~/providers/i18n-provider";

/**
 * A route module or asset from an older build that no longer exists on the server — what a
 * client still running the previous deploy hits when it navigates after a new deploy.
 */
export function isStaleBuildError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|Loading (CSS )?chunk \S+ failed/i.test(
    message,
  );
}

/**
 * A request that never got a response (Chrome, Firefox, Safari and Node wordings). During client
 * navigation this is usually a content blocker blocking the `.data` request while allowing full
 * page loads (EasyList Cookie's `/cookie-banner/*` rule did this to the Consents docs until they
 * moved to /docs/consents/).
 */
export function isNetworkFetchError(error: unknown): boolean {
  return (
    error instanceof TypeError &&
    /^(Failed to fetch|NetworkError when attempting to fetch resource\.?|Load failed|fetch failed)$/i.test(error.message.trim())
  );
}

/**
 * Load the current URL as a full page once. Guarded per URL for a minute, so a page that fails
 * as a document too shows the error page instead of reloading in a loop.
 */
function useFullPageRetry(recoverable: boolean) {
  const [retrying, setRetrying] = useState(recoverable);
  useEffect(() => {
    if (!recoverable) return;
    const key = `inta:full-load-retry:${window.location.pathname}${window.location.search}`;
    try {
      const last = Number(sessionStorage.getItem(key) ?? 0);
      if (Date.now() - last < 60_000) {
        setRetrying(false);
        return;
      }
      sessionStorage.setItem(key, String(Date.now()));
    } catch {
      /* storage blocked: still try once */
    }
    window.location.reload();
  }, [recoverable]);
  return retrying;
}

function Shell({
  eyebrow,
  title,
  body,
  children,
}: {
  eyebrow: string;
  title: string;
  body: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-3.75rem-12rem)] max-w-2xl flex-col justify-center px-4 py-16 sm:py-24">
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-fg sm:text-4xl">{title}</h1>
      <p className="mt-4 max-w-xl text-base leading-relaxed text-fg-muted">{body}</p>
      {children}
    </div>
  );
}

function Destinations() {
  const { t } = useI18n();
  const links = [
    { to: useLocalizedHref("/"), label: t("errorPage.home") },
    { to: useLocalizedHref("/docs"), label: t("errorPage.docs") },
    { to: useLocalizedHref("/status"), label: t("errorPage.status") },
  ];
  return (
    <ul className="mt-10 divide-y divide-line border-y border-line">
      {links.map((l) => (
        <li key={l.to}>
          <Link
            to={l.to}
            className="group flex items-center justify-between py-3.5 text-sm font-medium text-fg-soft transition-colors hover:text-accent"
          >
            {l.label}
            <ArrowRightIcon className="size-4 text-fg-faint transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function NotFoundView() {
  const { t } = useI18n();
  return (
    <Shell eyebrow={t("errorPage.notFoundEyebrow")} title={t("errorPage.notFoundTitle")} body={t("errorPage.notFoundBody")}>
      <div className="mt-8">
        <button type="button" onClick={() => requestOpenSearch()} className="btn-primary px-4 py-2.5">
          <SearchIcon className="size-4" />
          {t("errorPage.search")}
        </button>
      </div>
      <Destinations />
    </Shell>
  );
}

export function ErrorPage({ error }: { error: unknown }) {
  const { t } = useI18n();
  const stale = isStaleBuildError(error);
  const network = isNetworkFetchError(error);
  const reloading = useFullPageRetry(stale || network);

  useEffect(() => {
    // Keep the real error in the console so a report ("it showed this page") can be traced.
    if (!(isRouteErrorResponse(error) && error.status === 404)) console.error("[inta.dev] route error", error);
  }, [error]);

  // Rendered by the error boundary, so no route `meta` runs: set the title here (React 19 hoists
  // these into <head>). Error pages should never be indexed.
  const head = (title: string) => (
    <>
      <title>{`${title} · inta.dev`}</title>
      <meta name="robots" content="noindex" />
    </>
  );

  if (isRouteErrorResponse(error) && error.status === 404) {
    return (
      <>
        {head(t("errorPage.notFoundTitle"))}
        <NotFoundView />
      </>
    );
  }

  if (reloading) {
    return (
      <Shell
        eyebrow="inta.dev"
        title={stale ? t("errorPage.updatingTitle") : t("errorPage.retryingTitle")}
        body={stale ? t("errorPage.updatingBody") : t("errorPage.retryingBody")}
      >
        <span className="mt-8 block size-5 animate-spin rounded-full border-2 border-line border-t-accent" aria-hidden />
      </Shell>
    );
  }

  const status = isRouteErrorResponse(error) ? error.status : 500;
  const details =
    error instanceof Error
      ? `${error.name}: ${error.message}${import.meta.env.DEV && error.stack ? `\n\n${error.stack}` : ""}`
      : isRouteErrorResponse(error)
        ? `${error.status} ${error.statusText}`.trim()
        : null;

  return (
    <Shell eyebrow={t("errorPage.errorEyebrow", { status })} title={t("errorPage.errorTitle")} body={t("errorPage.errorBody")}>
      {head(t("errorPage.errorTitle"))}
      <div className="mt-8 flex flex-wrap gap-3">
        <button type="button" onClick={() => window.location.reload()} className="btn-primary px-4 py-2.5">
          {t("errorPage.reload")}
        </button>
        <button type="button" onClick={() => window.history.back()} className="btn-secondary px-4 py-2.5">
          {t("errorPage.goBack")}
        </button>
      </div>
      <Destinations />
      {details ? (
        <details className="mt-8 text-sm text-fg-subtle">
          <summary className="cursor-pointer select-none hover:text-fg-muted">{t("errorPage.technicalDetails")}</summary>
          <pre className="mt-3 max-h-80 overflow-auto rounded-lg border border-line bg-surface-muted p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-fg-muted">
            {details}
          </pre>
        </details>
      ) : null}
    </Shell>
  );
}
