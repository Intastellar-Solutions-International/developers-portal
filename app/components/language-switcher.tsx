import { useEffect, useRef, useState } from "react";

import {
  LOCALE_FLAG_EMOJI,
  SUPPORTED_LOCALES,
  localeToShortLabel,
  type Locale,
} from "~/lib/i18n/locale";
import { useI18n } from "~/providers/i18n-provider";
import { ChevronDownIcon } from "~/components/ui/icons";

const triggerClass =
  "inline-flex h-9 items-center gap-1 rounded-md border border-line bg-surface px-2 text-lg leading-none shadow-sm transition-colors hover:border-line-strong hover:bg-surface-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent";

const listClass =
  "absolute right-0 z-[100] mt-1 min-w-[8.5rem] rounded-md border border-line bg-surface py-1 shadow-lg";

const optionClass =
  "flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-subtle";

const optionActiveClass =
  "bg-accent-soft font-medium text-accent";

function LanguageFlagMenu({
  className = "",
  idPrefix = "lang",
}: {
  className?: string;
  /** Stable DOM ids for trigger/listbox (must be unique per menu instance on the page). */
  idPrefix?: string;
}) {
  const { locale, setLocale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const listId = `${idPrefix}-listbox`;
  const btnId = `${idPrefix}-trigger`;

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = (l: Locale) => {
    setLocale(l);
    setOpen(false);
  };

  return (
    <div className={`relative ${className}`.trim()} ref={wrapRef}>
      <button
        id={btnId}
        type="button"
        className={triggerClass}
        aria-haspopup="listbox"
        aria-expanded={open ? "true" : "false"}
        aria-controls={listId}
        aria-label={`${t("lang.label")}: ${t(`lang.${locale}`)}`}
        title={`${t("lang.label")}: ${t(`lang.${locale}`)}`}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="select-none" aria-hidden>
          {LOCALE_FLAG_EMOJI[locale]}
        </span>
        <span
          className="select-none text-[0.7rem] font-semibold tabular-nums tracking-wide text-fg-soft"
          aria-hidden
        >
          {localeToShortLabel(locale)}
        </span>
        <ChevronDownIcon className="size-3.5 shrink-0 text-fg-subtle" />
      </button>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-labelledby={btnId}
          className={listClass}
        >
          {SUPPORTED_LOCALES.map((l) => (
            <li key={l} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={l === locale ? "true" : "false"}
                className={`${optionClass} ${l === locale ? optionActiveClass : "text-fg-soft"}`}
                onClick={() => pick(l)}
              >
                <span className="text-lg leading-none" aria-hidden>
                  {LOCALE_FLAG_EMOJI[l]}
                </span>
                <span className="min-w-0">{t(`lang.${l}`)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function LanguageSwitcher({
  className = "",
  idPrefix,
}: {
  className?: string;
  idPrefix?: string;
}) {
  return <LanguageFlagMenu className={className} idPrefix={idPrefix} />;
}

/** Mobile drawer: labeled row of flag buttons (no nested menu). */
export function LanguageSwitcherMobileRow() {
  const { locale, setLocale, t } = useI18n();

  return (
    <div className="flex w-full flex-col gap-2 px-4 py-2">
      <span className="text-xs font-medium uppercase tracking-wide text-fg-subtle">
        {t("lang.label")}
      </span>
      <div
        className="flex gap-2"
        role="group"
        aria-label={t("lang.label")}
      >
        {SUPPORTED_LOCALES.map((l) => (
          <button
            key={l}
            type="button"
            className={`flex flex-1 flex-col items-center gap-1 rounded-lg border px-2 py-2.5 text-sm transition-colors ${
              l === locale
                ? "border-brand bg-accent-soft text-accent"
                : "border-line bg-surface text-fg-soft hover:border-line-strong hover:bg-surface-muted"
            }`}
            aria-pressed={l === locale ? "true" : "false"}
            aria-label={t(`lang.${l}`)}
            title={t(`lang.${l}`)}
            onClick={() => setLocale(l)}
          >
            <span className="text-2xl leading-none" aria-hidden>
              {LOCALE_FLAG_EMOJI[l]}
            </span>
            <span className="text-[0.65rem] font-semibold tabular-nums tracking-wide opacity-90">
              {localeToShortLabel(l)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
