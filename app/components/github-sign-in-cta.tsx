import { GitHubMarkIcon } from "~/components/github-mark-icon";

export type GitHubSignInCtaVariant = "login" | "compact" | "profile";

const buttonClass: Record<GitHubSignInCtaVariant, string> = {
  login:
    "btn-secondary w-full cursor-pointer gap-2.5 py-2.5 shadow-xs",
  compact:
    "inline-flex cursor-pointer items-center justify-center gap-2.5 rounded-lg border border-line-strong bg-surface px-4 py-2.5 text-sm font-semibold text-fg shadow-sm hover:border-line-strong hover:bg-surface-muted",
  profile:
    "inline-flex cursor-pointer items-center justify-center gap-2.5 rounded-lg border border-line-strong bg-surface px-4 py-2 text-sm font-semibold text-fg shadow-sm hover:border-line-strong hover:bg-surface-muted",
};

const formClass: Record<GitHubSignInCtaVariant, string> = {
  login: "block w-full",
  compact: "inline-block",
  profile: "mt-3 inline-block",
};

/**
 * Starts GitHub OAuth via GET navigation (no RR `Link`), so SSR and hydration stay aligned during Vite HMR.
 */
export function GitHubSignInCta({
  action,
  label,
  variant,
  onBeforeSubmit,
}: {
  action: string;
  label: string;
  variant: GitHubSignInCtaVariant;
  /** Runs immediately before the GET navigation (e.g. stash pending doc bookmark). */
  onBeforeSubmit?: () => void;
}) {
  return (
    <form
      action={action}
      method="get"
      className={formClass[variant]}
      onSubmit={() => {
        onBeforeSubmit?.();
      }}
    >
      <button type="submit" className={buttonClass[variant]}>
        <span
          className="flex h-5 w-5 shrink-0 items-center justify-center text-current"
          aria-hidden
        >
          <GitHubMarkIcon />
        </span>
        <span className="leading-snug">{label}</span>
      </button>
    </form>
  );
}
