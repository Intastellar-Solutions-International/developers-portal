import { formatDateMedium } from "~/lib/format-datetime";
import { useI18n } from "~/providers/i18n-provider";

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

  return (
    <p
      className="not-prose mt-8 flex items-center gap-2 text-sm text-fg-subtle"
      title={hint}
    >
      <span className="size-1.5 rounded-full bg-brand" aria-hidden />
      {t("docs.lastUpdated")}{" "}
      <time dateTime={lastUpdated} className="font-medium text-fg-muted">
        {formatted}
      </time>
    </p>
  );
}
