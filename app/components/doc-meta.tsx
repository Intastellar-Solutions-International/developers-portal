import { ExternalLinkIcon } from "~/components/ui/icons";
import { formatDateMedium } from "~/lib/format-datetime";
import { useI18n } from "~/providers/i18n-provider";

export const DOCS_HELP_URL = "https://help.intastellar.eu/";
export const DOCS_ISSUES_URL = "https://github.com/felixaschultz/intastellar-consents-banner/issues";

/** Article footer: when the page last changed, and where to ask about it. */
export function DocMeta({
  lastUpdated,
  lastUpdatedSource,
}: {
  lastUpdated: string;
  lastUpdatedSource: "frontmatter" | "file";
}) {
  const { t } = useI18n();
  const formatted = formatDateMedium(lastUpdated);

  const hint =
    lastUpdatedSource === "frontmatter"
      ? "Set in front matter"
      : "From file modification time";

  const linkClass = "inline-flex items-center gap-1 font-medium text-fg-muted transition-colors hover:text-accent";

  return (
    <div className="not-prose mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-6 text-sm text-fg-subtle">
      <p className="flex items-center gap-2" title={hint}>
        <span className="size-1.5 rounded-full bg-brand" aria-hidden />
        {t("docs.lastUpdated")}{" "}
        <time dateTime={lastUpdated} className="font-medium text-fg-muted">
          {formatted}
        </time>
      </p>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span>{t("docs.footerQuestions")}</span>
        <a href={DOCS_HELP_URL} target="_blank" rel="noreferrer noopener" className={linkClass}>
          {t("docs.helpCenterLabel")} <ExternalLinkIcon className="size-3.5" />
        </a>
        <a href={DOCS_ISSUES_URL} target="_blank" rel="noreferrer noopener" className={linkClass}>
          GitHub <ExternalLinkIcon className="size-3.5" />
        </a>
      </p>
    </div>
  );
}
