import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";

import { CheckIcon, ChevronDownIcon } from "~/components/ui/icons";
import { useI18n } from "~/providers/i18n-provider";

export type DocsProductOption = {
  slug: string;
  title: string;
  href: string;
  /** Logo mark from public/images/products; the API reference has none. */
  mark?: string;
};

/** Logo marks for products that have one. */
export const DOCS_PRODUCT_MARK: Record<string, string> = {
  "cookie-banner": "/images/products/consents.svg",
  analytics: "/images/products/analytics.svg",
  shield: "/images/products/shield.svg",
  "accounts-sign-in": "/images/products/accounts.svg",
};

function CodeMark({ className = "" }: { className?: string }) {
  return (
    <span className={`grid place-items-center rounded-md bg-fg text-canvas ${className}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} className="size-3.5">
        <path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

function Mark({ option, size }: { option: DocsProductOption; size: "sm" | "md" }) {
  const box = size === "md" ? "h-6 w-9" : "h-5 w-7";
  if (!option.mark) {
    return (
      <span className={`flex shrink-0 items-center justify-center ${box}`}>
        <CodeMark className={size === "md" ? "size-6" : "size-5"} />
      </span>
    );
  }
  return (
    <span className={`flex shrink-0 items-center justify-center ${box}`}>
      <img src={option.mark} alt="" aria-hidden="true" className="max-h-full max-w-full" />
    </span>
  );
}

/** The current product, as a button that opens a list of every product's docs. */
export function DocsProductSwitcher({
  current,
  products,
}: {
  current: string;
  products: DocsProductOption[];
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const active = products.find((p) => p.slug === current);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!active) return null;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`${t("docs.switchProduct")}: ${active.title}`}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2.5 rounded-lg border border-line bg-surface px-2.5 py-2 text-left shadow-xs transition-colors hover:border-line-strong"
      >
        <Mark option={active} size="md" />
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-fg">{active.title}</span>
        <ChevronDownIcon className={`size-4 shrink-0 text-fg-faint transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <div className="absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-lg border border-line bg-surface p-1 shadow-lg">
          <p className="px-2.5 pt-1.5 pb-1 text-[11px] font-medium text-fg-faint">{t("docs.switchProduct")}</p>
          <ul>
            {products.map((p) => {
              const isCurrent = p.slug === current;
              return (
                <li key={p.slug}>
                  <Link
                    to={p.href}
                    aria-current={isCurrent ? "page" : undefined}
                    onClick={() => setOpen(false)}
                    className={[
                      "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors",
                      isCurrent ? "bg-accent-soft font-medium text-fg" : "text-fg-muted hover:bg-subtle hover:text-fg",
                    ].join(" ")}
                  >
                    <Mark option={p} size="sm" />
                    <span className="min-w-0 flex-1 truncate">{p.title}</span>
                    {isCurrent ? <CheckIcon className="size-4 shrink-0 text-accent" /> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
