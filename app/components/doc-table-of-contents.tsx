import { useEffect, useState } from "react";

import { useDocHeadings } from "~/hooks/use-doc-headings";
import { useI18n } from "~/providers/i18n-provider";

/** Collapsible in-page TOC for viewports below `lg`; the sticky desktop TOC takes over from `lg`. */
export function DocTableOfContentsMobile() {
  const { t } = useI18n();
  const headings = useDocHeadings();
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState("");

  useEffect(() => {
    setOpen(false);
    setActiveId(headings[0]?.id ?? "");
  }, [headings]);

  useEffect(() => {
    if (headings.length === 0) return;

    const offset = 96;
    const update = () => {
      if (window.scrollY < 24) {
        setActiveId(headings[0]?.id ?? "");
        return;
      }
      let current = headings[0]?.id ?? "";
      for (const h of headings) {
        const el = document.getElementById(h.id);
        if (!el) continue;
        const top = el.getBoundingClientRect().top;
        if (top <= offset) current = h.id;
      }
      setActiveId(current);
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [headings]);

  if (headings.length === 0) return null;

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    history.replaceState(null, "", `#${id}`);
    setActiveId(id);
    setOpen(false);
  };

  return (
    <div className="not-prose mb-6 lg:hidden">
      <button
        type="button"
        className="flex w-full items-center justify-between rounded-lg border border-line bg-surface-muted px-4 py-3 text-left text-sm font-medium text-fg-soft"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {t("docs.onThisPage")}
        <span className="text-fg-subtle" aria-hidden>
          {open ? "▾" : "▸"}
        </span>
      </button>
      {open ? (
        <ul className="mt-2 space-y-0.5 rounded-lg border border-line bg-surface p-2">
          {headings.map((h) => (
            <li key={h.id}>
              <button
                type="button"
                className={[
                  "w-full rounded-md px-3 py-2 text-left text-sm transition-colors",
                  h.depth === 3 ? "pl-6" : "pl-3",
                  activeId === h.id
                    ? "bg-accent-soft font-medium text-accent"
                    : "text-fg-muted hover:bg-subtle",
                ].join(" ")}
                onClick={() => scrollTo(h.id)}
              >
                {h.text}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Sticky in-page TOC with scroll-spy; reads h2/h3 ids from the rendered MDX article. */
export function DocTableOfContents() {
  const { t } = useI18n();
  const headings = useDocHeadings();
  const [activeId, setActiveId] = useState("");

  useEffect(() => {
    setActiveId(headings[0]?.id ?? "");
  }, [headings]);

  useEffect(() => {
    if (headings.length === 0) return;

    const offset = 96;

    const update = () => {
      if (window.scrollY < 24) {
        setActiveId(headings[0]?.id ?? "");
        return;
      }
      let current = headings[0]?.id ?? "";
      for (const h of headings) {
        const el = document.getElementById(h.id);
        if (!el) continue;
        const top = el.getBoundingClientRect().top;
        if (top <= offset) current = h.id;
      }
      setActiveId(current);
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [headings]);

  if (headings.length === 0) return null;

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    history.replaceState(null, "", `#${id}`);
    setActiveId(id);
  };

  return (
    <aside className="hidden w-44 shrink-0 lg:block xl:w-54">
      <nav className="sticky top-24 space-y-3" aria-label={t("docs.onThisPage")}>
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-fg">
          {t("docs.onThisPage")}
        </p>
        <ul className="space-y-0.5 border-l border-line">
          {headings.map((h) => (
            <li key={h.id}>
              <a
                href={`#${h.id}`}
                className={[
                  "block border-l-2 py-1.5 text-sm leading-snug transition-colors -ml-px",
                  h.depth === 3 ? "pl-5" : "pl-3",
                  activeId === h.id
                    ? "border-brand font-medium text-fg"
                    : "border-transparent text-fg-subtle hover:border-line-strong hover:text-fg",
                ].join(" ")}
                onClick={(e) => {
                  e.preventDefault();
                  scrollTo(h.id);
                }}
              >
                {h.text}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
}
