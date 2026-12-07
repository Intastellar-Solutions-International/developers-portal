import { Link } from "react-router";

import { ArrowLeftIcon, ArrowRightIcon } from "~/components/ui/icons";
import type { DocsNavLink } from "~/lib/docs.server";
import { useI18n } from "~/providers/i18n-provider";

const cardClass =
  "card-interactive group flex flex-1 items-center gap-4 px-5 py-4 hover:border-brand/50";

export function DocPrevNext({
  prev,
  next,
}: {
  prev?: DocsNavLink;
  next?: DocsNavLink;
}) {
  const { t } = useI18n();
  if (!prev && !next) return null;

  return (
    <nav
      className="not-prose mt-14 grid gap-3 sm:grid-cols-2"
      aria-label={`${t("docs.previous")} / ${t("docs.next")}`}
    >
      {prev ? (
        <Link to={prev.href} className={cardClass}>
          <ArrowLeftIcon className="shrink-0 text-fg-faint transition-transform group-hover:-translate-x-0.5 group-hover:text-accent" />
          <span className="min-w-0">
            <span className="block text-xs font-medium text-fg-subtle">
              {t("docs.previous")}
            </span>
            <span className="mt-0.5 block truncate font-semibold text-fg">
              {prev.label}
            </span>
          </span>
        </Link>
      ) : (
        <span className="hidden sm:block" aria-hidden />
      )}
      {next ? (
        <Link to={next.href} className={`${cardClass} justify-end text-right`}>
          <span className="min-w-0">
            <span className="block text-xs font-medium text-fg-subtle">
              {t("docs.next")}
            </span>
            <span className="mt-0.5 block truncate font-semibold text-fg">
              {next.label}
            </span>
          </span>
          <ArrowRightIcon className="shrink-0 text-fg-faint transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
        </Link>
      ) : null}
    </nav>
  );
}
