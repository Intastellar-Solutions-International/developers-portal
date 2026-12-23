import { useRef, useSyncExternalStore, type KeyboardEvent } from "react";

import {
  getColorSchemeIsDarkServerSnapshot,
  getColorSchemeIsDarkSnapshot,
  subscribeColorScheme,
} from "~/lib/color-scheme";
import { useColorScheme } from "~/providers/color-scheme-provider";
import { useI18n } from "~/providers/i18n-provider";
import { MoonIcon, SunIcon } from "~/components/ui/icons";

function useResolvedColorSchemeIsDark(): boolean {
  return useSyncExternalStore(
    subscribeColorScheme,
    getColorSchemeIsDarkSnapshot,
    getColorSchemeIsDarkServerSnapshot,
  );
}

const trackClass =
  "inline-flex rounded-full bg-subtle/90 p-0.5";

const segmentClass =
  "flex h-9 w-9 items-center justify-center rounded-full transition-colors";

const segmentInactiveClass =
  "text-fg-subtle hover:text-fg-soft";

const segmentActiveClass =
  "bg-surface text-accent shadow-sm";

function SunMoonToggle({ className = "" }: { className?: string }) {
  const { setPreference } = useColorScheme();
  const { t } = useI18n();
  const isDark = useResolvedColorSchemeIsDark();
  const lightRef = useRef<HTMLButtonElement>(null);
  const darkRef = useRef<HTMLButtonElement>(null);

  /** Radio group pattern: one Tab stop; arrow keys switch theme and move focus. */
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const nextDark = !isDark;
    setPreference(nextDark ? "dark" : "light");
    (nextDark ? darkRef : lightRef).current?.focus();
  };

  return (
    <div
      className={`${trackClass} ${className}`.trim()}
      role="radiogroup"
      aria-label={t("a11y.colorTheme")}
      onKeyDown={onKeyDown}
    >
      <button
        type="button"
        role="radio"
        ref={lightRef}
        tabIndex={!isDark ? 0 : -1}
        className={`${segmentClass} ${!isDark ? segmentActiveClass : segmentInactiveClass}`}
        aria-checked={!isDark}
        aria-label={t("a11y.lightTheme")}
        title={t("a11y.lightTheme")}
        onClick={() => setPreference("light")}
      >
        <SunIcon className="size-4.5" />
      </button>
      <button
        type="button"
        role="radio"
        ref={darkRef}
        tabIndex={isDark ? 0 : -1}
        className={`${segmentClass} ${isDark ? segmentActiveClass : segmentInactiveClass}`}
        aria-checked={isDark}
        aria-label={t("a11y.darkTheme")}
        title={t("a11y.darkTheme")}
        onClick={() => setPreference("dark")}
      >
        <MoonIcon className="size-4.5" />
      </button>
    </div>
  );
}

export function ColorSchemeToggle() {
  return <SunMoonToggle />;
}

/** Full-width row for the mobile drawer — icons only, same behavior as the header control. */
export function ColorSchemeToggleMobileRow() {
  return (
    <div className="flex w-full items-center justify-center px-4 py-2">
      <SunMoonToggle />
    </div>
  );
}

/** One icon button that flips between light and dark; shows the theme it switches to. */
export function ColorSchemeIconButton({ className = "" }: { className?: string }) {
  const { setPreference } = useColorScheme();
  const { t } = useI18n();
  const isDark = useResolvedColorSchemeIsDark();
  const label = isDark ? t("nav.switchToLight") : t("nav.switchToDark");
  return (
    <button
      type="button"
      onClick={() => setPreference(isDark ? "light" : "dark")}
      aria-label={label}
      title={label}
      className={`grid size-9 place-items-center rounded-lg text-fg-muted transition-colors hover:bg-subtle hover:text-fg ${className}`.trim()}
    >
      {isDark ? <SunIcon className="size-[18px]" /> : <MoonIcon className="size-[18px]" />}
    </button>
  );
}
