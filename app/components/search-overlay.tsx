import { useEffect, useRef } from "react";

import { SearchPanel } from "~/components/search-panel";
import { useI18n } from "~/providers/i18n-provider";
import type { SearchDocument } from "~/lib/search-index.server";

export function SearchOverlay({
  open,
  onClose,
  documents,
  loading,
  onNavigate,
}: {
  open: boolean;
  onClose: () => void;
  documents: SearchDocument[];
  loading: boolean;
  onNavigate: (href: string) => void;
}) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDivElement>(null);

  /** Return focus to whatever opened the dialog (header button, ⌘K / Ctrl K target) when it closes. */
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    return () => opener?.focus?.();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      // Keep Tab inside the dialog while it is open.
      if (e.key === "Tab" && dialogRef.current) {
        const focusable = [
          ...dialogRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ].filter((el) => el.offsetParent !== null);
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        } else if (!dialogRef.current.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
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

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-black/50 px-4 pt-[min(12vh,6rem)] pb-8"
      role="presentation"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="search-overlay-title"
        className="flex max-h-[min(75vh,640px)] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-line bg-surface-muted shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {loading ? (
          <div className="p-8 text-center text-sm text-fg-subtle">
            {t("search.loading")}
          </div>
        ) : (
          <SearchPanel
            documents={documents}
            variant="overlay"
            autoFocus={open}
            onPick={(href) => {
              onClose();
              onNavigate(href);
            }}
          />
        )}
      </div>
    </div>
  );
}
