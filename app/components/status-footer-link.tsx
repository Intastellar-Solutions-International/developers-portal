import { useEffect, useState } from "react";
import { Link } from "react-router";

import { withLocalePrefix } from "~/lib/i18n/localized-path";
import { useI18n } from "~/providers/i18n-provider";

const linkClass =
  "text-fg-muted transition-colors hover:text-accent";

type StatusJson = {
  snapshot: {
    overallOk: boolean;
    checkedAt: string;
  } | null;
};

/** One request per page load, shared by the header and footer. */
let statusRequest: Promise<StatusJson["snapshot"]> | null = null;

/** Latest status snapshot: `undefined` while loading, `null` when unavailable. */
export function useStatusSnapshot() {
  const [snapshot, setSnapshot] = useState<StatusJson["snapshot"] | undefined>(
    undefined,
  );

  useEffect(() => {
    let cancelled = false;
    statusRequest ??= fetch("/api/status.json")
      .then((r) => r.json() as Promise<StatusJson>)
      .then((j) => j.snapshot)
      .catch(() => {
        statusRequest = null;
        return null;
      });
    void statusRequest.then((snap) => {
      if (!cancelled) setSnapshot(snap);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return snapshot;
}

export function statusDotClass(snapshot: StatusJson["snapshot"] | undefined) {
  if (!snapshot) return "bg-zinc-400";
  return snapshot.overallOk ? "bg-emerald-500" : "bg-red-500";
}

/**
 * Footer link to `/status` with a small indicator from `/api/status.json`.
 */
export function StatusFooterLink() {
  const { t, locale } = useI18n();
  const snapshot = useStatusSnapshot();
  const dotClass = statusDotClass(snapshot);

  return (
    <Link
      to={withLocalePrefix("/status", locale)}
      className={`${linkClass} inline-flex items-center gap-1.5`}
      title={
        snapshot && !snapshot.overallOk
          ? t("footer.statusDegraded")
          : t("footer.statusOk")
      }
    >
      <span
        className={`size-1.5 shrink-0 rounded-full ${dotClass}`}
        aria-hidden
      />
      {t("footer.statusOk")}
    </Link>
  );
}
