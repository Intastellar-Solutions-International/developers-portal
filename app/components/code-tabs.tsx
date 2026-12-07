import { useId, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router";

import { CopyCodeControl } from "~/components/mdx-pretty-code-figure";

export type CodeTab = {
  id: string;
  label: string;
  /** Raw source, used for copying. */
  code: string;
  /** Pre-highlighted HTML from `highlightCode` (server-rendered, trusted). */
  html: string;
  /** Optional link under the code, e.g. to this tab's full quick start. */
  footer?: { href: string; label: string };
};

/**
 * Tabbed, copyable code card with the same frame as docs code blocks.
 * Follows the WAI-ARIA tabs pattern: arrow keys / Home / End move between tabs.
 */
export function CodeTabs({
  tabs,
  label,
  className = "",
}: {
  tabs: CodeTab[];
  /** Accessible name for the tab list. */
  label: string;
  className?: string;
}) {
  const [active, setActive] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const baseId = useId();
  const current = tabs[active] ?? tabs[0];

  const focusTab = (i: number) => {
    const next = (i + tabs.length) % tabs.length;
    setActive(next);
    tabRefs.current[next]?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowRight") focusTab(active + 1);
    else if (e.key === "ArrowLeft") focusTab(active - 1);
    else if (e.key === "Home") focusTab(0);
    else if (e.key === "End") focusTab(tabs.length - 1);
    else return;
    e.preventDefault();
  };

  if (!current) return null;

  return (
    <div className={`code-frame shadow-card ${className}`}>
      <div className="relative flex h-10 items-end border-b border-line bg-[var(--code-header-bg)] pr-28">
        <div role="tablist" aria-label={label} className="flex h-full gap-1 overflow-x-auto px-2">
          {tabs.map((tab, i) => {
            const selected = i === active;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`${baseId}-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`${baseId}-panel`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActive(i)}
                onKeyDown={onKeyDown}
                className={`-mb-px whitespace-nowrap border-b-2 px-2.5 text-xs font-semibold transition-colors ${
                  selected
                    ? "border-brand text-fg"
                    : "border-transparent text-fg-subtle hover:text-fg"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <CopyCodeControl getText={() => current.code} />
      </div>
      <div
        role="tabpanel"
        id={`${baseId}-panel`}
        aria-labelledby={`${baseId}-tab-${current.id}`}
        tabIndex={0}
        // Highlighted on the server from static snippets in the codebase.
        dangerouslySetInnerHTML={{ __html: current.html }}
      />
      {current.footer ? (
        <div className="flex justify-end border-t border-line bg-[var(--code-header-bg)] px-4 py-2.5">
          <Link
            to={current.footer.href}
            className="text-sm font-semibold text-accent transition-colors hover:text-accent-hover"
          >
            {current.footer.label} →
          </Link>
        </div>
      ) : null}
    </div>
  );
}
