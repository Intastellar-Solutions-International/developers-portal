import { Fragment, useEffect, useRef, useState } from "react";
import {
  Form,
  Link,
  redirect,
  useActionData,
  useLoaderData,
  useNavigation,
} from "react-router";

import type { Route } from "./+types/account.shield";
import { CheckIcon, ClipboardIcon } from "~/components/ui/icons";
import { copyToClipboard } from "~/lib/copy-to-clipboard";
import { docHref, getDefaultVersionSlug } from "~/lib/docs-versions";
import type { Locale } from "~/lib/i18n/locale";
import { withLocalePrefix } from "~/lib/i18n/localized-path";
import { interpolate, translatePath } from "~/lib/i18n/messages";
import { resolveLocaleFromRequest } from "~/lib/i18n/resolve-locale.server";
import { resolvePortalSessionForRequest } from "~/lib/portal-account.server";
import { publicAccountToResolved } from "~/lib/portal-user.server";
import {
  SHIELD_DOCS_PRODUCT,
  SHIELD_PRODUCT_NAME,
  SHIELD_SECRET_ENV_NAME,
  shieldInstallSnippet,
  shortenSecretPrefix,
  shortenSiteKey,
  type ShieldOrganisation,
  type ShieldSite,
} from "~/lib/shield";
import {
  describeShieldFailure,
  listOrganisations,
  listShieldSites,
  mutateShieldSite,
  readIntastellarAccountToken,
  type ShieldMutation,
} from "~/lib/shield.server";
import { useIntastellarAuth } from "~/providers/intastellar-auth-provider";
import { useI18n, useLocalizedHref } from "~/providers/i18n-provider";

export function meta({ loaderData }: Route.MetaArgs) {
  const locale = loaderData?.locale ?? "en";
  return [
    {
      title: interpolate(translatePath(locale, "shield.metaTitle"), {
        product: SHIELD_PRODUCT_NAME,
      }),
    },
  ];
}

type ShieldLoaderData = { locale: Locale } & (
  | { state: "reauth" }
  | { state: "error"; error: string }
  | { state: "no-orgs" }
  | {
      state: "ready";
      organisations: ShieldOrganisation[];
      /** Null while several organisations exist and none is chosen. */
      organisationId: string | null;
      sites: ShieldSite[];
      sitesError: string | null;
    }
);

export async function loader({ request }: Route.LoaderArgs): Promise<ShieldLoaderData> {
  const locale = resolveLocaleFromRequest(request);
  const { account } = await resolvePortalSessionForRequest(request);
  const user = publicAccountToResolved(account);
  if (!user) {
    const url = new URL(request.url);
    const back = encodeURIComponent(`${url.pathname}${url.search}`);
    throw redirect(`${withLocalePrefix("/account/login", locale)}?redirect=${back}`);
  }

  const token = readIntastellarAccountToken(request);
  if (!token) return { locale, state: "reauth" };

  const orgs = await listOrganisations(token, user.email);
  if (!orgs.ok) {
    const f = describeShieldFailure(locale, orgs);
    if (f.kind === "reauth") return { locale, state: "reauth" };
    return { locale, state: "error", error: translatePath(locale, "shield.errOrganisations") };
  }
  if (orgs.data.length === 0) return { locale, state: "no-orgs" };

  const requested = new URL(request.url).searchParams.get("org");
  const selected =
    orgs.data.find((o) => o.id === requested) ??
    (orgs.data.length === 1 ? orgs.data[0]! : null);
  if (!selected) {
    return {
      locale,
      state: "ready",
      organisations: orgs.data,
      organisationId: null,
      sites: [],
      sitesError: null,
    };
  }

  const sites = await listShieldSites({
    token,
    organisationId: selected.id,
    email: user.email,
  });
  if (!sites.ok) {
    const f = describeShieldFailure(locale, sites);
    if (f.kind === "reauth") return { locale, state: "reauth" };
    return {
      locale,
      state: "ready",
      organisations: orgs.data,
      organisationId: selected.id,
      sites: [],
      sitesError: f.message,
    };
  }
  return {
    locale,
    state: "ready",
    organisations: orgs.data,
    organisationId: selected.id,
    sites: sites.data,
    sitesError: null,
  };
}

type Intent = ShieldMutation["action"];

export type ShieldActionData =
  | {
      ok: true;
      intent: Intent;
      siteId: string | null;
      /** Only after `create` / `rotate`; lives in this response and component state, nowhere else. */
      issued: { label: string; siteKey: string; secretKey: string } | null;
    }
  | { ok: false; intent: Intent | null; siteId: string | null; reauth: boolean; error: string };

const INTENTS: Intent[] = ["create", "update", "rotate", "revoke"];

export async function action({ request }: Route.ActionArgs): Promise<ShieldActionData> {
  const locale = resolveLocaleFromRequest(request);
  const form = await request.formData();
  const rawIntent = String(form.get("intent") ?? "") as Intent;
  const intent = INTENTS.includes(rawIntent) ? rawIntent : null;
  const siteId = String(form.get("id") ?? "") || null;
  const organisationId = String(form.get("org") ?? "");

  const { account } = await resolvePortalSessionForRequest(request);
  const user = publicAccountToResolved(account);
  const token = readIntastellarAccountToken(request);
  if (!user || !token) {
    return {
      ok: false,
      intent,
      siteId,
      reauth: true,
      error: describeShieldFailure(locale, { status: 401 }).message,
    };
  }
  if (!intent || !organisationId) {
    return { ok: false, intent, siteId, reauth: false, error: translatePath(locale, "shield.errGeneric") };
  }

  const label = String(form.get("label") ?? "").trim().slice(0, 80);
  const domains = String(form.get("domains") ?? "");
  const body: ShieldMutation =
    intent === "create"
      ? { action: "create", label, domains }
      : intent === "update"
        ? { action: "update", id: siteId ?? "", label, domains }
        : { action: intent, id: siteId ?? "" };

  const r = await mutateShieldSite({ token, organisationId, email: user.email }, body);
  if (!r.ok) {
    const f = describeShieldFailure(locale, r, intent);
    return { ok: false, intent, siteId, reauth: f.kind === "reauth", error: f.message };
  }
  const { site, secretKey } = r.data;
  return {
    ok: true,
    intent,
    siteId: site?.id ?? siteId,
    issued:
      secretKey && site
        ? { label: site.label, siteKey: site.siteKey, secretKey }
        : null,
  };
}

const btnSecondaryClass = "btn-secondary px-3 py-1.5 font-medium text-fg-soft";
const btnDangerClass =
  "rounded-lg border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 disabled:opacity-60 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950/40";
const btnIconClass =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line-strong bg-surface text-fg-soft transition-colors hover:bg-surface-muted disabled:opacity-60";
const linkClass =
  "font-medium text-accent hover:text-accent-hover underline-offset-2 hover:underline";
const alertClass =
  "rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-100";
const codeClass = "rounded bg-surface-muted px-1 text-xs";

function IconEye({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function IconEyeOff({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
      <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
      <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
      <line x1="2" x2="22" y1="2" y2="22" />
    </svg>
  );
}

/** Icon button; `copy` resolves to whether the clipboard write worked. */
function CopyIconButton({ label, copy }: { label: string; copy: () => Promise<boolean> }) {
  const { t } = useI18n();
  const [state, setState] = useState<"idle" | "busy" | "copied" | "failed">("idle");
  return (
    <button
      type="button"
      className={btnIconClass}
      aria-label={state === "copied" ? t("shield.copied") : state === "failed" ? t("shield.copyFailed") : label}
      title={state === "copied" ? t("shield.copied") : state === "failed" ? t("shield.copyFailed") : label}
      disabled={state === "busy"}
      onClick={() => {
        setState("busy");
        void copy().then((ok) => {
          setState(ok ? "copied" : "failed");
          window.setTimeout(() => setState("idle"), ok ? 2000 : 2500);
        });
      }}
    >
      {state === "copied" ? <CheckIcon className="h-4 w-4" /> : <ClipboardIcon className="h-4 w-4" />}
    </button>
  );
}

/** Full value with a copy button; used for keys right after they're issued. */
function KeyField({ id, label, help, value }: { id: string; label: string; help: string; value: string }) {
  const { t } = useI18n();
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-fg-muted">
        {label}
      </label>
      <div className="mt-1 flex items-center gap-2">
        <input id={id} readOnly value={value} className="field mt-0 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
        <CopyIconButton label={t("shield.copyValue", { label })} copy={() => copyToClipboard(value)} />
      </div>
      <p className="mt-1 text-xs text-fg-subtle">{help}</p>
    </div>
  );
}

class SecretFetchError extends Error {
  constructor(
    readonly kind: string,
    message: string,
  ) {
    super(message);
  }
}

function SiteFormFields({ idPrefix, site }: { idPrefix: string; site?: ShieldSite }) {
  const { t } = useI18n();
  return (
    <div className="grid gap-4 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
      <div className="min-w-0">
        <label htmlFor={`${idPrefix}-label`} className="block text-xs font-medium text-fg-muted">
          {t("shield.nameLabel")}
        </label>
        <input
          id={`${idPrefix}-label`}
          name="label"
          type="text"
          maxLength={80}
          defaultValue={site?.label ?? ""}
          placeholder={t("shield.namePlaceholder")}
          className="field mt-1"
          autoComplete="off"
        />
      </div>
      <div className="min-w-0">
        <label htmlFor={`${idPrefix}-domains`} className="block text-xs font-medium text-fg-muted">
          {t("shield.domainsLabel")}
        </label>
        <input
          id={`${idPrefix}-domains`}
          name="domains"
          type="text"
          required
          defaultValue={site?.domains.join(", ") ?? ""}
          placeholder={t("shield.domainsPlaceholder")}
          className="field mt-1"
          autoComplete="off"
          aria-describedby={`${idPrefix}-domains-hint`}
        />
      </div>
      <p id={`${idPrefix}-domains-hint`} className="text-xs text-fg-subtle sm:col-span-2">
        {t("shield.domainsHint")}
      </p>
    </div>
  );
}

type RowMode = "edit" | "rotate" | "revoke";

export default function AccountShield() {
  const loaderData = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const { t, locale } = useI18n();
  const { configured: ssoConfigured, signin } = useIntastellarAuth();
  const loginHref = useLocalizedHref("/account/login");
  const tp = (key: string, vars?: Record<string, string | number>) =>
    t(key, { product: SHIELD_PRODUCT_NAME, ...vars });

  const [showCreate, setShowCreate] = useState(false);
  const [openRow, setOpenRow] = useState<{ id: string; mode: RowMode } | null>(null);
  /** Secrets shown with the eye button. Memory only: gone on reload or navigation. */
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [revealing, setRevealing] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [revealUnsupported, setRevealUnsupported] = useState(false);
  /** Seeded from the action response so the keys also render server-side (no-JS form post). */
  const [issued, setIssued] = useState<{ intent: Intent; label: string; siteKey: string; secretKey: string } | null>(() =>
    actionData?.ok && actionData.issued ? { intent: actionData.intent, ...actionData.issued } : null,
  );
  const [clientReauth, setClientReauth] = useState(() => actionData?.ok === false && actionData.reauth);
  const [signingIn, setSigningIn] = useState(false);

  const organisationId = loaderData.state === "ready" ? loaderData.organisationId : null;
  const shownOrganisationId = useRef(organisationId);

  /** Fresh loader data (e.g. after "Sign in again") clears a reauth prompt from a failed action. */
  useEffect(() => {
    setClientReauth(false);
  }, [loaderData]);

  useEffect(() => {
    if (!actionData) return;
    if (actionData.ok) {
      setOpenRow(null);
      if (actionData.intent === "create") setShowCreate(false);
      if (actionData.issued) setIssued({ intent: actionData.intent, ...actionData.issued });
      if (actionData.siteId && actionData.intent !== "create") {
        const id = actionData.siteId;
        setRevealed(({ [id]: _, ...rest }) => rest);
      }
    } else if (actionData.reauth) {
      setClientReauth(true);
    }
  }, [actionData]);

  /** Switching organisation drops everything tied to the previous one. */
  useEffect(() => {
    if (shownOrganisationId.current === organisationId) return;
    shownOrganisationId.current = organisationId;
    setRevealed({});
    setRowErrors({});
    setOpenRow(null);
    setIssued(null);
  }, [organisationId]);

  async function fetchSecret(id: string): Promise<string> {
    const res = await fetch("/api/shield/secret", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ org: organisationId, id, locale }),
    });
    const body = (await res.json().catch(() => ({}))) as { secretKey?: string; kind?: string; error?: string };
    if (!res.ok || !body.secretKey) {
      throw new SecretFetchError(body.kind ?? "message", body.error ?? t("shield.errGeneric"));
    }
    return body.secretKey;
  }

  function handleSecretError(id: string, err: unknown) {
    if (err instanceof SecretFetchError && err.kind === "unsupported") {
      setRevealUnsupported(true);
      return;
    }
    if (err instanceof SecretFetchError && err.kind === "reauth") {
      setClientReauth(true);
      return;
    }
    setRowErrors((p) => ({ ...p, [id]: err instanceof Error ? err.message : t("shield.errGeneric") }));
  }

  async function revealSecret(id: string) {
    setRevealing(id);
    setRowErrors(({ [id]: _, ...rest }) => rest);
    try {
      const secret = await fetchSecret(id);
      setRevealed((p) => ({ ...p, [id]: secret }));
    } catch (err) {
      handleSecretError(id, err);
    } finally {
      setRevealing(null);
    }
  }

  async function copySecret(id: string): Promise<boolean> {
    const known = revealed[id];
    if (known) return copyToClipboard(known);
    setRowErrors(({ [id]: _, ...rest }) => rest);
    const pending = fetchSecret(id);
    pending.catch(() => {});
    /** A promise-valued ClipboardItem keeps the click's user activation while the secret loads (Safari needs this). */
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      try {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/plain": pending.then((s) => new Blob([s], { type: "text/plain" })),
          }),
        ]);
        return true;
      } catch {
        /* reveal failed, or no promise support: handled below */
      }
    }
    try {
      return await copyToClipboard(await pending);
    } catch (err) {
      handleSecretError(id, err);
      return false;
    }
  }

  async function signInAgain() {
    setSigningIn(true);
    try {
      await signin();
    } finally {
      setSigningIn(false);
    }
  }

  const docsHref = docHref(locale, SHIELD_DOCS_PRODUCT, getDefaultVersionSlug(SHIELD_DOCS_PRODUCT), "getting-started");
  const needsReauth = loaderData.state === "reauth" || clientReauth;
  const actionError = actionData && !actionData.ok && !actionData.reauth ? actionData.error : null;
  const submittingIntent = navigation.formData?.get("intent");
  const submittingId = navigation.formData?.get("id");

  const organisations = loaderData.state === "ready" ? loaderData.organisations : [];

  return (
    <section className="card p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-medium text-fg">{SHIELD_PRODUCT_NAME}</h2>
          <p className="mt-1 text-sm text-fg-muted">{tp("shield.intro")}</p>
        </div>
        {!needsReauth && organisations.length > 1 ? (
          <Form method="get" className="flex items-center gap-2">
            <label htmlFor="shield-org" className="text-xs font-medium text-fg-muted">
              {t("shield.orgLabel")}
            </label>
            <select
              id="shield-org"
              name="org"
              className="field mt-0 w-auto max-w-[16rem]"
              defaultValue={organisationId ?? ""}
              key={organisationId ?? ""}
              onChange={(e) => e.currentTarget.form?.requestSubmit()}
            >
              {organisationId == null ? (
                <option value="" disabled>
                  {t("shield.orgChoose")}
                </option>
              ) : null}
              {organisations.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
            <noscript>
              <button type="submit" className={btnSecondaryClass}>
                {t("shield.orgSwitch")}
              </button>
            </noscript>
          </Form>
        ) : !needsReauth && organisations.length === 1 ? (
          <p className="text-sm text-fg-muted">
            <span className="text-xs font-medium">{t("shield.orgLabel")}:</span> {organisations[0]!.name}
          </p>
        ) : null}
      </div>

      <div className="mt-6 space-y-6">
        {needsReauth ? (
          <div className="rounded-lg border border-line bg-surface-muted px-4 py-4">
            <p className="font-medium text-fg">{t("shield.reauthTitle")}</p>
            <p className="mt-1 text-sm text-fg-muted">{tp("shield.reauthBody")}</p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {ssoConfigured ? (
                <button type="button" className="btn-primary" disabled={signingIn} onClick={() => void signInAgain()}>
                  {signingIn ? t("shield.busy") : t("shield.reauthButton")}
                </button>
              ) : null}
              <Link to={`${loginHref}?redirect=${encodeURIComponent(withLocalePrefix("/account/shield", locale))}`} className={linkClass}>
                {t("shield.reauthLink")}
              </Link>
            </div>
          </div>
        ) : loaderData.state === "error" ? (
          <p className={alertClass} role="alert">
            {loaderData.error}
          </p>
        ) : loaderData.state === "no-orgs" ? (
          <p className="text-sm text-fg-muted">{tp("shield.noOrgs")}</p>
        ) : loaderData.state === "ready" && loaderData.organisationId == null ? (
          <p className="text-sm text-fg-muted">{t("shield.orgPickPrompt")}</p>
        ) : loaderData.state === "ready" ? (
          <>
            {actionError ? (
              <p className={alertClass} role="alert">
                {actionError}
              </p>
            ) : null}
            {loaderData.sitesError ? (
              <p className={alertClass} role="alert">
                {loaderData.sitesError}
              </p>
            ) : null}

            {issued ? (
              <div
                className="space-y-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-4 text-sm text-emerald-950 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-50"
                role="status"
              >
                <div>
                  <p className="font-medium">
                    {issued.intent === "rotate"
                      ? t("shield.rotatedTitle", { label: issued.label || t("shield.untitled") })
                      : t("shield.issuedTitle", { label: issued.label || t("shield.untitled") })}
                  </p>
                  <p className="mt-1">
                    {issued.intent === "rotate"
                      ? t("shield.rotatedBody", { env: SHIELD_SECRET_ENV_NAME })
                      : t("shield.issuedBody", { env: SHIELD_SECRET_ENV_NAME })}
                  </p>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <KeyField id="issued-site-key" label={t("shield.siteKey")} help={t("shield.siteKeyHelp")} value={issued.siteKey} />
                  <KeyField
                    id="issued-secret"
                    label={t("shield.secretKey")}
                    help={t("shield.secretHelp", { env: SHIELD_SECRET_ENV_NAME })}
                    value={issued.secretKey}
                  />
                </div>
                {issued.intent === "create" ? (
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium">{t("shield.snippetTitle")}</p>
                      <CopyIconButton
                        label={t("shield.copySnippet")}
                        copy={() => copyToClipboard(shieldInstallSnippet(issued.siteKey))}
                      />
                    </div>
                    <pre className="mt-2 overflow-x-auto rounded border border-line bg-surface px-3 py-2 font-mono text-xs text-fg">
                      {shieldInstallSnippet(issued.siteKey)}
                    </pre>
                    <p className="mt-2 text-xs">
                      {t("shield.snippetHint")}{" "}
                      <Link to={docsHref} className={linkClass}>
                        {t("shield.docsLink")}
                      </Link>
                    </p>
                  </div>
                ) : null}
                <button type="button" className={btnSecondaryClass} onClick={() => setIssued(null)}>
                  {t("shield.dismiss")}
                </button>
              </div>
            ) : null}

            {showCreate ? (
              <Form method="post" className="space-y-4 rounded-lg border border-line px-4 py-4">
                <input type="hidden" name="intent" value="create" />
                <input type="hidden" name="org" value={loaderData.organisationId ?? ""} />
                <p className="text-sm font-medium text-fg">{t("shield.addSite")}</p>
                <SiteFormFields idPrefix="shield-new" />
                <div className="flex flex-wrap gap-2">
                  <button type="submit" className="btn-primary" disabled={busy}>
                    {busy && submittingIntent === "create" ? t("shield.busy") : t("shield.createKeys")}
                  </button>
                  <button type="button" className={btnSecondaryClass} onClick={() => setShowCreate(false)}>
                    {t("shield.cancel")}
                  </button>
                </div>
              </Form>
            ) : null}

            {loaderData.sites.length === 0 && !loaderData.sitesError && !showCreate ? (
              <div className="rounded-lg border border-dashed border-line-strong px-4 py-8 text-center">
                <p className="font-medium text-fg">{t("shield.emptyTitle")}</p>
                <p className="mx-auto mt-1 max-w-md text-sm text-fg-muted">{tp("shield.emptyBody")}</p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-4">
                  <button type="button" className="btn-primary" onClick={() => setShowCreate(true)}>
                    {t("shield.addSite")}
                  </button>
                  <Link to={docsHref} className={linkClass}>
                    {t("shield.docsLink")}
                  </Link>
                </div>
              </div>
            ) : null}

            {loaderData.sites.length > 0 ? (
              <div className="space-y-3">
                {!showCreate ? (
                  <div className="flex justify-end">
                    <button type="button" className="btn-primary" onClick={() => setShowCreate(true)}>
                      {t("shield.addSite")}
                    </button>
                  </div>
                ) : null}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[52rem] text-left text-sm">
                    <thead>
                      <tr className="border-b border-line text-fg-subtle">
                        <th className="pb-2 pr-4 font-medium">{t("shield.colSite")}</th>
                        <th className="pb-2 pr-4 font-medium">{t("shield.siteKey")}</th>
                        <th className="pb-2 pr-4 font-medium">{t("shield.secretKey")}</th>
                        <th className="pb-2 pr-4 font-medium">{t("shield.colLast30")}</th>
                        <th className="pb-2 text-right font-medium">
                          <span className="sr-only">{t("shield.colActions")}</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {loaderData.sites.map((s) => {
                        const label = s.label || t("shield.untitled");
                        const mode = openRow?.id === s.id ? openRow.mode : null;
                        const canReveal = s.secretViewable && !revealUnsupported;
                        const topReasons = Object.entries(s.last30.reasons)
                          .sort((a, b) => b[1] - a[1])
                          .slice(0, 3);
                        const rowBusy = busy && submittingId === s.id;
                        return (
                          <Fragment key={s.id}>
                            <tr className="border-b border-line align-top">
                              <td className="max-w-[16rem] py-3 pr-4">
                                <p className="truncate font-medium text-fg" title={label}>
                                  {label}
                                </p>
                                <p className="mt-0.5 truncate text-xs text-fg-muted" title={s.domains.join(", ")}>
                                  {s.domains.join(", ") || "—"}
                                </p>
                              </td>
                              <td className="whitespace-nowrap py-3 pr-4">
                                <div className="flex items-center gap-2">
                                  <code className="font-mono text-xs text-fg-muted" title={s.siteKey}>
                                    {shortenSiteKey(s.siteKey)}
                                  </code>
                                  <CopyIconButton label={t("shield.copySiteKey")} copy={() => copyToClipboard(s.siteKey)} />
                                </div>
                              </td>
                              <td className="whitespace-nowrap py-3 pr-4">
                                <div className="flex items-center gap-2">
                                  <code className="font-mono text-xs text-fg-muted">
                                    {shortenSecretPrefix(s.secretPrefix)}
                                  </code>
                                  {canReveal ? (
                                    <>
                                      <CopyIconButton label={t("shield.copySecret")} copy={() => copySecret(s.id)} />
                                      {revealed[s.id] ? (
                                        <button
                                          type="button"
                                          className={btnIconClass}
                                          aria-label={t("shield.hideSecret")}
                                          title={t("shield.hideSecret")}
                                          onClick={() => setRevealed(({ [s.id]: _, ...rest }) => rest)}
                                        >
                                          <IconEyeOff className="h-4 w-4" />
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          className={btnIconClass}
                                          aria-label={t("shield.showSecret")}
                                          title={t("shield.showSecret")}
                                          disabled={revealing === s.id}
                                          onClick={() => void revealSecret(s.id)}
                                        >
                                          <IconEye className="h-4 w-4" />
                                        </button>
                                      )}
                                    </>
                                  ) : null}
                                </div>
                                {revealed[s.id] ? (
                                  <input
                                    readOnly
                                    aria-label={t("shield.secretKey")}
                                    value={revealed[s.id]}
                                    className="field mt-2 w-64 font-mono text-[0.7rem]"
                                    onFocus={(e) => e.currentTarget.select()}
                                  />
                                ) : null}
                                {!s.secretViewable ? (
                                  <p className="mt-1 whitespace-normal text-[0.7rem] leading-snug text-fg-subtle">
                                    {t("shield.secretNotViewable")}
                                  </p>
                                ) : null}
                                {rowErrors[s.id] ? (
                                  <p className="mt-1 max-w-[16rem] whitespace-normal text-[0.7rem] leading-snug text-red-600 dark:text-red-400" role="alert">
                                    {rowErrors[s.id]}
                                  </p>
                                ) : null}
                              </td>
                              <td className="whitespace-nowrap py-3 pr-4">
                                <p className="text-fg">
                                  <span className="text-emerald-700 dark:text-emerald-400">{t("shield.passed", { count: s.last30.passed })}</span>
                                  <span className="text-fg-faint"> · </span>
                                  <span className="text-red-700 dark:text-red-400">{t("shield.blocked", { count: s.last30.blocked })}</span>
                                </p>
                                {topReasons.length > 0 ? (
                                  <p className="mt-0.5 text-xs text-fg-subtle" title={t("shield.mainReasons")}>
                                    {topReasons.map(([r, n]) => `${r} ${n}`).join(", ")}
                                  </p>
                                ) : null}
                              </td>
                              <td className="py-3 text-right">
                                <div className="flex flex-nowrap items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    className={btnSecondaryClass}
                                    aria-expanded={mode === "edit"}
                                    onClick={() => setOpenRow(mode === "edit" ? null : { id: s.id, mode: "edit" })}
                                  >
                                    {t("shield.actDomains")}
                                  </button>
                                  <button
                                    type="button"
                                    className={btnSecondaryClass}
                                    aria-expanded={mode === "rotate"}
                                    onClick={() => setOpenRow(mode === "rotate" ? null : { id: s.id, mode: "rotate" })}
                                  >
                                    {t("shield.actNewSecret")}
                                  </button>
                                  <button
                                    type="button"
                                    className={btnDangerClass}
                                    aria-expanded={mode === "revoke"}
                                    onClick={() => setOpenRow(mode === "revoke" ? null : { id: s.id, mode: "revoke" })}
                                  >
                                    {t("shield.actRemove")}
                                  </button>
                                </div>
                              </td>
                            </tr>
                            {mode ? (
                              <tr className="border-b border-line bg-surface-muted">
                                <td colSpan={5} className="px-4 py-4">
                                  <Form method="post" className="space-y-3">
                                    <input type="hidden" name="org" value={loaderData.organisationId ?? ""} />
                                    <input type="hidden" name="id" value={s.id} />
                                    {mode === "edit" ? (
                                      <>
                                        <input type="hidden" name="intent" value="update" />
                                        <SiteFormFields idPrefix={`shield-edit-${s.id}`} site={s} />
                                      </>
                                    ) : (
                                      <>
                                        <input type="hidden" name="intent" value={mode} />
                                        <p className="font-medium text-fg">
                                          {mode === "rotate"
                                            ? t("shield.confirmRotateTitle", { label })
                                            : t("shield.confirmRevokeTitle", { label })}
                                        </p>
                                        <p className="text-sm text-fg-muted">
                                          {mode === "rotate"
                                            ? t("shield.confirmRotateBody", { env: SHIELD_SECRET_ENV_NAME })
                                            : t("shield.confirmRevokeBody")}
                                        </p>
                                      </>
                                    )}
                                    <div className="flex flex-wrap gap-2">
                                      <button
                                        type="submit"
                                        disabled={busy}
                                        className={mode === "revoke" ? btnDangerClass : "btn-primary"}
                                      >
                                        {rowBusy
                                          ? t("shield.busy")
                                          : mode === "edit"
                                            ? t("shield.save")
                                            : mode === "rotate"
                                              ? t("shield.confirmRotate")
                                              : t("shield.confirmRevoke")}
                                      </button>
                                      <button type="button" className={btnSecondaryClass} onClick={() => setOpenRow(null)}>
                                        {t("shield.cancel")}
                                      </button>
                                    </div>
                                  </Form>
                                </td>
                              </tr>
                            ) : null}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-fg-subtle">
                  {t("shield.footHint")}{" "}
                  <code className={codeClass}>{SHIELD_SECRET_ENV_NAME}</code>.{" "}
                  <Link to={docsHref} className={linkClass}>
                    {t("shield.docsLink")}
                  </Link>
                </p>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </section>
  );
}
