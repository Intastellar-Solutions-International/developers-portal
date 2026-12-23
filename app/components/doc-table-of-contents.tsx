import { useEffect, useState } from "react";

import { DOCS_HELP_URL, DOCS_ISSUES_URL } from "~/components/doc-meta";
import { ArrowRightIcon, ChevronDownIcon } from "~/components/ui/icons";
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
        <ChevronDownIcon className={`size-4 text-fg-subtle transition-transform ${open ? "rotate-180" : ""}`} />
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

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    history.replaceState(null, "", `#${id}`);
    setActiveId(id);
  };

  return (
    <aside className="hidden w-48 shrink-0 lg:block xl:w-56">
      <div className="sticky top-24 flex max-h-[calc(100dvh-7rem)] flex-col gap-6">
        {headings.length > 0 ? (
        <nav className="min-h-0 space-y-3 overflow-y-auto [scrollbar-width:thin]" aria-label={t("docs.onThisPage")}>
          <p className="text-[13px] font-semibold text-fg">{t("docs.onThisPage")}</p>
          <ul className="border-l border-line">
            {headings.map((h) => (
              <li key={h.id}>
                <a
                  href={`#${h.id}`}
                  className={[
                    "-ml-px block border-l-2 py-1.5 text-[13px] leading-snug transition-colors",
                    h.depth === 3 ? "pl-6" : "pl-3.5",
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
          <button
            type="button"
            onClick={() => {
              window.scrollTo({ top: 0, behavior: "smooth" });
              history.replaceState(null, "", window.location.pathname + window.location.search);
            }}
            className="pl-3.5 text-[13px] text-fg-subtle transition-colors hover:text-accent"
          >
            ↑ {t("docs.backToTop")}
          </button>
        </nav>
        ) : null}
        <div className="shrink-0 rounded-lg border border-line bg-surface-muted p-4">
          <p className="text-[13px] font-semibold text-fg">{t("docs.helpCardTitle")}</p>
          <p className="mt-1 text-[13px] leading-relaxed text-fg-subtle">{t("docs.helpCardBody")}</p>
          <div className="mt-3 flex flex-col gap-1.5 text-[13px]">
            <a href={DOCS_HELP_URL} target="_blank" rel="noreferrer noopener" className="group inline-flex items-center gap-1.5 font-medium text-accent hover:text-accent-hover">
              {t("docs.helpCenterLabel")}
              <ArrowRightIcon className="size-3 transition-transform group-hover:translate-x-0.5" />
            </a>
            <a href={DOCS_ISSUES_URL} target="_blank" rel="noreferrer noopener" className="group inline-flex items-center gap-1.5 font-medium text-accent hover:text-accent-hover">
              {t("docs.faqHelpGithub")}
              <ArrowRightIcon className="size-3 transition-transform group-hover:translate-x-0.5" />
            </a>
          </div>
        </div>
      </div>
    </aside>
  );
}
