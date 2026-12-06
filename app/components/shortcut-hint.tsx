import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

function isApplePlatform(): boolean {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = nav.userAgentData?.platform ?? nav.platform ?? nav.userAgent;
  return /mac|iphone|ipad|ipod/i.test(platform);
}

/**
 * "⌘K" on Apple platforms, "Ctrl K" elsewhere. The server can't know the platform, so it renders
 * "⌘K" and the client switches right after hydration (no hydration mismatch).
 */
export function useSearchShortcutLabel(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => (isApplePlatform() ? "⌘K" : "Ctrl K"),
    () => "⌘K",
  );
}

export function ShortcutHint({ className }: { className?: string }) {
  const label = useSearchShortcutLabel();
  return (
    <kbd className={className} aria-hidden>
      {label}
    </kbd>
  );
}
