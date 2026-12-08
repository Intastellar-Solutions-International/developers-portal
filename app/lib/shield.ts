/**
 * Spam protection for website forms. "Intastellar Shield" is a working name:
 * UI copy interpolates `{{product}}` from this constant, so a rename happens here
 * (plus the docs front matter under `content/docs/shield/`).
 */
export const SHIELD_PRODUCT_NAME = "Intastellar Shield";

/** Docs product slug (`/docs/shield/v1/...`). */
export const SHIELD_DOCS_PRODUCT = "shield";

export const SHIELD_WIDGET_SCRIPT_URL =
  "https://analytics.consentsmanagement.com/api/shield-widget";

/** Environment variable name suggested for the secret key in UI copy. */
export const SHIELD_SECRET_ENV_NAME = "INTA_SHIELD_SECRET";

export type ShieldOrganisation = { id: string; name: string };

export type ShieldSite = {
  id: string;
  label: string;
  domains: string[];
  siteKey: string;
  secretPrefix: string;
  secretViewable: boolean;
  createdAt: string;
  last30: { passed: number; blocked: number; reasons: Record<string, number> };
};

/** `shk_df52a…dd74` → `shk_df52…dd74`; short keys are returned unchanged. */
export function shortenSiteKey(key: string): string {
  const m = key.match(/^([a-z]+_)(.*)$/);
  if (!m) return key;
  const [, prefix, rest] = m;
  if (rest!.length <= 10) return key;
  return `${prefix}${rest!.slice(0, 4)}…${rest!.slice(-4)}`;
}

/** `shs_8147343…` → `shs_8147…` */
export function shortenSecretPrefix(prefix: string): string {
  const m = prefix.replace(/…$/, "").match(/^([a-z]+_)(.*)$/);
  if (!m) return prefix;
  return `${m[1]}${m[2]!.slice(0, 4)}…`;
}

export function shieldInstallSnippet(siteKey: string): string {
  return `<script src="${SHIELD_WIDGET_SCRIPT_URL}" async defer></script>\n<div class="inta-shield" data-sitekey="${siteKey}"></div>`;
}
