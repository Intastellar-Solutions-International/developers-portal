import {
  Children,
  isValidElement,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

/**
 * Tabs over several fenced code blocks in MDX (e.g. HTML / Next.js / Remix / GTM variants).
 * Each child keeps its own highlighting and copy button; only the active one is visible.
 *
 * ```mdx
 * <CodeGroup labels={["HTML", "Next.js"]}>
 * ```html
 * …
 * ```
 * ```tsx
 * …
 * ```
 * </CodeGroup>
 * ```
 */
export function CodeGroup({ labels, children }: { labels: string[]; children: ReactNode }) {
  const panels = Children.toArray(children).filter(isValidElement);
  const [active, setActive] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const baseId = useId();
  const count = Math.min(labels.length, panels.length);

  const focusTab = (i: number) => {
    const next = (i + count) % count;
    setActive(next);
    tabRefs.current[next]?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowRight") focusTab(active + 1);
    else if (e.key === "ArrowLeft") focusTab(active - 1);
    else if (e.key === "Home") focusTab(0);
    else if (e.key === "End") focusTab(count - 1);
    else return;
    e.preventDefault();
  };

  return (
    <div className="code-group not-prose my-7">
      <div role="tablist" aria-label="Code variants" className="flex gap-1 overflow-x-auto border-b border-line">
        {labels.slice(0, count).map((label, i) => {
          const selected = i === active;
          return (
            <button
              key={label}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${i}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${i}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(i)}
              onKeyDown={onKeyDown}
              className={`-mb-px whitespace-nowrap rounded-t-md border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                selected ? "border-brand text-fg" : "border-transparent text-fg-subtle hover:text-fg"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
      {panels.slice(0, count).map((panel, i) => (
        <div
          key={i}
          role="tabpanel"
          id={`${baseId}-panel-${i}`}
          aria-labelledby={`${baseId}-tab-${i}`}
          hidden={i !== active}
          className="pt-3"
        >
          {panel}
        </div>
      ))}
    </div>
  );
}
