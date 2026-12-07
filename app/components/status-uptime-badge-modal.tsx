import { useEffect, useId, useState } from "react";

import type { StatusPageCopy } from "~/lib/status-page-copy";
import type { Locale } from "~/lib/i18n/locale";

function escapeHtmlAttr(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");
}

export function StatusUptimeBadgeModal({
  open,
  onClose,
  copy,
  locale,
}: {
  open: boolean;
  onClose: () => void;
  copy: StatusPageCopy;
  locale: Locale;
}) {
  const titleId = useId();
  const descId = useId();
  const previewHeadingId = useId();
  const [copied, setCopied] = useState<"iframe" | "json" | null>(null);
  const [previewTheme, setPreviewTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const isDark = document.documentElement.classList.contains("dark");
    setPreviewTheme(isDark ? "dark" : "light");
  }, [open]);

  useEffect(() => {
    if (!copied) return;
    const tmr = window.setTimeout(() => setCopied(null), 2000);
    return () => window.clearTimeout(tmr);
  }, [copied]);

  if (!open) return null;

  const origin =
    typeof window !== "undefined" ? window.location.origin : "";
  const badgeParams = new URLSearchParams({
    locale,
    theme: previewTheme,
  });
  const badgeUrl = `${origin}/api/status/uptime/badge?${badgeParams.toString()}`;
  const jsonUrl = `${origin}/api/status/uptime?locale=${locale}`;
  const iframeTitleEscaped = escapeHtmlAttr(copy.embedIframeTitle);
  const iframeSnippet =
    origin.length > 0
      ? `<iframe
  src="${badgeUrl}"
  title="${iframeTitleEscaped}"
  width="320"
  height="200"
  style="border:0;border-radius:10px;max-width:100%"
  loading="lazy"
></iframe>`
      : "";

  async function copyText(text: string, key: "iframe" | "json") {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
    } catch {
      /* ignore */
    }
  }

  const previewChrome =
    previewTheme === "light"
      ? "border-line bg-zinc-100"
      : "border-zinc-700 bg-zinc-950";

  return (
    <div
      className="fixed inset-0 z-100 flex items-start justify-center bg-black/50 px-4 pt-[min(10vh,5rem)] pb-8"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="max-h-[min(85vh,720px)] w-full max-w-lg overflow-y-auto card p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h2
            id={titleId}
            className="text-lg font-semibold text-fg"
          >
            {copy.embedModalTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-md px-2 py-1 text-sm font-medium text-fg-subtle hover:bg-subtle hover:text-fg-soft"
          >
            {copy.embedModalClose}
          </button>
        </div>
        <p
          id={descId}
          className="mt-2 text-sm leading-relaxed text-fg-muted"
        >
          {copy.embedModalIntro}
        </p>

        <section className="mt-5" aria-labelledby={previewHeadingId}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3
              id={previewHeadingId}
              className="text-xs font-semibold uppercase tracking-wide text-fg-subtle"
            >
              {copy.embedPreviewHeading}
            </h3>
            <fieldset className="m-0 inline-flex rounded-lg border border-line bg-subtle/90 p-0.5">
              <legend className="sr-only">{copy.embedThemeLabel}</legend>
              <label
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  previewTheme === "light"
                    ? "bg-surface text-fg shadow-sm"
                    : "text-fg-muted hover:text-fg"
                }`}
              >
                <input
                  type="radio"
                  name="badge-preview-theme"
                  value="light"
                  checked={previewTheme === "light"}
                  onChange={() => setPreviewTheme("light")}
                  className="sr-only"
                />
                {copy.embedThemeLight}
              </label>
              <label
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  previewTheme === "dark"
                    ? "bg-surface text-fg shadow-sm"
                    : "text-fg-muted hover:text-fg"
                }`}
              >
                <input
                  type="radio"
                  name="badge-preview-theme"
                  value="dark"
                  checked={previewTheme === "dark"}
                  onChange={() => setPreviewTheme("dark")}
                  className="sr-only"
                />
                {copy.embedThemeDark}
              </label>
            </fieldset>
          </div>
          <div
            className={`mt-3 flex min-h-[184px] items-center justify-center overflow-hidden rounded-xl border p-4 ${previewChrome}`}
          >
            {origin ? (
              <iframe
                key={`${locale}-${previewTheme}`}
                src={badgeUrl}
                title={`${copy.embedPreviewHeading}: ${copy.embedIframeTitle}`}
                width={280}
                height={168}
                className="rounded-[10px] border-0 shadow-md"
                loading="lazy"
              />
            ) : (
              <p className="text-center text-xs text-fg-subtle">
                {copy.embedOpenOnSite}
              </p>
            )}
          </div>
        </section>

        <section className="mt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">
              {copy.embedIframeHeading}
            </h3>
            <button
              type="button"
              disabled={!iframeSnippet}
              onClick={() => copyText(iframeSnippet, "iframe")}
              className="rounded-md border border-line bg-surface-muted px-2.5 py-1 text-xs font-medium text-fg-soft hover:bg-subtle disabled:opacity-50"
            >
              {copied === "iframe" ? copy.embedCopied : copy.embedCopy}
            </button>
          </div>
          <pre className="mt-2 overflow-x-auto rounded-lg border border-line bg-surface-muted p-3 text-[0.7rem] leading-relaxed text-fg-soft">
            <code>
              {iframeSnippet || copy.embedOpenOnSite}
            </code>
          </pre>
        </section>

        <section className="mt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">
              {copy.embedJsonHeading}
            </h3>
            <button
              type="button"
              disabled={origin.length === 0}
              onClick={() => copyText(jsonUrl, "json")}
              className="rounded-md border border-line bg-surface-muted px-2.5 py-1 text-xs font-medium text-fg-soft hover:bg-subtle disabled:opacity-50"
            >
              {copied === "json" ? copy.embedCopied : copy.embedCopy}
            </button>
          </div>
          <p className="mt-1 text-xs text-fg-subtle">
            {copy.embedJsonHint}
          </p>
          <pre className="mt-2 overflow-x-auto rounded-lg border border-line bg-surface-muted p-3 text-[0.7rem] leading-relaxed text-fg-soft">
            <code>{origin ? jsonUrl : copy.embedOpenOnSite}</code>
          </pre>
        </section>
      </div>
    </div>
  );
}
