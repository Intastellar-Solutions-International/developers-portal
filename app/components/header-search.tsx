import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { searchDocuments } from "~/lib/docs-search";
import type { SearchDocument } from "~/lib/search-index.server";
import { useI18n } from "~/providers/i18n-provider";
import { CloseIcon, SearchIcon } from "~/components/ui/icons";

/** Shown before anything is typed: the first page people usually need for each product. */
const SUGGESTED_SUFFIXES = [
  "/cookie-banner/v1/quickstart",
  "/cookie-banner/v1/javascript/getting-started",
  "/analytics/v1/getting-started",
  "/shield/v1/getting-started",
  "/accounts-sign-in/v1/web/getting-started",
  "/api/v1/authentication",
  "/cookie-banner/v1/google-consent-mode",
  "/cookie-banner/v1/wordpress/getting-started",
];

const PRODUCT_NAME_KEYS: Record<string, string> = {
  "cookie-banner": "nav.intastellarConsents",
  analytics: "nav.intastellarAnalytics",
  shield: "nav.intastellarShield",
  "accounts-sign-in": "nav.intastellarAccounts",
  api: "nav.apiReference",
};

const MAX_RESULTS = 8;

/** Bolds the parts of `text` that match a query token (the last token as a prefix). */
function highlight(text: string, query: string): ReactNode {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return text;
  const esc = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(${esc.join("|")})`, "giu");
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) out.push(text.slice(last, i));
    out.push(
      <strong key={i} className="font-semibold text-fg">
        {m[0]}
      </strong>,
    );
    last = i + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** "javascript/getting-started" → "javascript › getting started" */
function pathTrail(href: string): string {
  const tail = href.replace(/^(\/[a-z-]{2,5})?\/docs\/[^/]+\/v\d+\/?/, "");
  return tail.split("/").filter(Boolean).map((p) => p.replace(/-/g, " ")).join(" › ");
}

/**
 * Inline search in the site header: the field takes the nav's place (logo and account controls
 * stay), and results drop down underneath. Replaces the old modal; ⌘K / Ctrl K and every "search" button open it.
 */
export function HeaderSearch({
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
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement as HTMLElement | null;
    setQ("");
    setActive(0);
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      cancelAnimationFrame(id);
      openerRef.current?.focus?.();
    };
  }, [open]);

  const suggested = useMemo(() => {
    const picks = SUGGESTED_SUFFIXES.flatMap((s) => documents.find((d) => d.href.endsWith(s)) ?? []);
    return picks.length ? picks : documents.slice(0, MAX_RESULTS);
  }, [documents]);

  const query = q.trim();
  const list = useMemo(
    () => (query ? searchDocuments(query, documents, MAX_RESULTS) : suggested),
    [query, documents, suggested],
  );

  useEffect(() => setActive(0), [query]);

  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-hit="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  if (!open) return null;

  const pick = (href: string) => {
    onClose();
    onNavigate(href);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      if (q) setQ("");
      else onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(list.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && list[active]) {
      e.preventDefault();
      pick(list[active].href);
    }
  };

  const activeId = list[active] ? `inta-search-hit-${active}` : undefined;

  return (
    <>
      {/* Dims the page; clicking outside closes. Starts below the header. */}
      <div
        className="fixed inset-x-0 top-[3.75rem] bottom-0 z-40 bg-black/20 backdrop-blur-[1px] dark:bg-black/50"
        aria-hidden
        onClick={onClose}
      />
      {/* Fills the slot the header gives it, between the logo and the account controls. */}
      <div className="relative z-50 w-full" role="search">
        <div>
          <div className="relative">
            <div className="flex h-11 w-full items-center gap-3 rounded-xl border border-line bg-surface px-4 shadow-sm sm:rounded-b-none sm:border-b-0">
              <SearchIcon className="size-5 shrink-0 text-fg-subtle" />
              <input
                ref={inputRef}
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder={t("search.inlinePlaceholder")}
                aria-label={t("search.inputAria")}
                role="combobox"
                aria-expanded="true"
                aria-controls="inta-search-results"
                aria-activedescendant={activeId}
                autoComplete="off"
                spellCheck={false}
                className="header-search-input h-full min-w-0 flex-1 border-0 bg-transparent text-base text-fg shadow-none outline-none ring-0 placeholder:text-fg-faint focus:border-0 focus:shadow-none focus:outline-none focus:ring-0 focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
              />
              <kbd className="hidden rounded border border-line bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-fg-faint sm:inline">
                esc
              </kbd>
              <button
                type="button"
                onClick={onClose}
                aria-label={t("search.close")}
                className="-mr-2 grid size-8 shrink-0 place-items-center rounded-md text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
              >
                <CloseIcon className="size-4.5" />
              </button>
            </div>

            {/* Attached under the field from sm; on phones the field is narrow, so the results span the screen. */}
            <div className="fixed inset-x-2 top-[3.5rem] overflow-hidden rounded-xl border border-line bg-surface shadow-2xl sm:absolute sm:inset-x-0 sm:top-full sm:rounded-t-none">
              <div className="max-h-[min(70vh,34rem)] overflow-y-auto border-t border-line">
                {loading ? (
                  <p className="px-6 py-8 text-sm text-fg-subtle sm:px-12">{t("search.loading")}</p>
                ) : (
                  <>
                    <p className="px-6 pt-6 pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-fg-subtle sm:px-12">
                      {query ? t("search.resultsHeading") : t("search.suggested")}
                    </p>
                    {list.length ? (
                      <ul id="inta-search-results" role="listbox" ref={listRef} className="pb-3">
                        {list.map((hit, i) => (
                          <li
                            key={hit.id}
                            id={`inta-search-hit-${i}`}
                            data-hit={i}
                            role="option"
                            aria-selected={i === active}
                          >
                            <button
                              type="button"
                              tabIndex={-1}
                              onMouseMove={() => setActive(i)}
                              onClick={() => pick(hit.href)}
                              className={[
                                "flex w-full items-baseline gap-4 px-6 py-3 text-left transition-colors sm:px-12",
                                i === active ? "bg-subtle" : "",
                              ].join(" ")}
                            >
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[15px] text-fg-soft">{highlight(hit.title, query)}</span>
                                {hit.description ? (
                                  <span className="mt-0.5 block truncate text-[13px] text-fg-subtle">{hit.description}</span>
                                ) : null}
                              </span>
                              <span className="hidden max-w-[40%] shrink-0 truncate text-xs text-fg-faint md:block">
                                {PRODUCT_NAME_KEYS[hit.product] ? t(PRODUCT_NAME_KEYS[hit.product]) : hit.product}
                                {pathTrail(hit.href) ? ` › ${pathTrail(hit.href)}` : ""}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="px-6 pt-2 pb-8 text-sm text-fg-muted sm:px-12">{t("search.noResults")}</p>
                    )}
                  </>
                )}
              </div>
              <div className="hidden items-center gap-4 border-t border-line bg-surface-muted px-6 py-2.5 text-xs text-fg-subtle sm:flex sm:px-12">
                <span><kbd className="font-mono">↑↓</kbd> {t("search.hintNavigate")}</span>
                <span><kbd className="font-mono">↵</kbd> {t("search.hintOpen")}</span>
                <span><kbd className="font-mono">esc</kbd> {t("search.hintClose")}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
