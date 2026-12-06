"use client";

import {
  useCallback,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type MouseEvent,
} from "react";

import { useI18n } from "~/providers/i18n-provider";
import { ClipboardIcon } from "~/components/ui/icons";

async function copyToClipboard(text: string): Promise<boolean> {
  if (text.length === 0) return false;

  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      /* try fallback */
    }
  }

  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "0";
    ta.style.left = "0";
    ta.style.width = "1px";
    ta.style.height = "1px";
    ta.style.padding = "0";
    ta.style.border = "none";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function CopyCodeControl({ getText }: { getText: () => string }) {
  const { t } = useI18n();
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  const onClick = useCallback(
    async (e: MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const text = getText();
      const ok = await copyToClipboard(text);
      setState(ok ? "copied" : "failed");
      window.setTimeout(() => setState("idle"), ok ? 2000 : 2500);
    },
    [getText],
  );

  const label =
    state === "copied"
      ? t("docs.copied")
      : state === "failed"
        ? t("docs.copyFailed")
        : t("docs.copyCode");

  return (
    <button
      type="button"
      className={`code-copy-btn pointer-events-auto absolute right-2 top-1.5 z-20 inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors ${state === "copied" ? "text-emerald-600 dark:text-emerald-400" : "text-fg-subtle hover:bg-subtle hover:text-fg"}`}
      onClick={onClick}
      onPointerDown={(e) => e.stopPropagation()}
      aria-label={label}
      title={label}
    >
      <ClipboardIcon className="size-3.5 shrink-0 opacity-80" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

function isRehypePrettyCodeFigure(props: Record<string, unknown>): boolean {
  const v =
    props["data-rehype-pretty-code-figure"] ??
    props.dataRehypePrettyCodeFigure;
  return v !== undefined && v !== false;
}

/**
 * Wraps rehype-pretty-code figures so the copy control is real React UI (DOM
 * injection under MDX output is cleared on reconcile).
 */
export function MdxPrettyCodeFigure(
  props: ComponentPropsWithoutRef<"figure">,
) {
  const p = props as Record<string, unknown>;
  if (!isRehypePrettyCodeFigure(p)) {
    return <figure {...props} />;
  }

  const { children, className, ...rest } = props;
  const rootRef = useRef<HTMLDivElement>(null);

  const getText = useCallback(() => {
    const root = rootRef.current;
    if (!root) return "";
    const pre = root.querySelector("pre");
    if (!pre) return "";
    const code = pre.querySelector("code");
    const raw = code?.textContent ?? pre.textContent ?? "";
    return raw.replace(/\u00a0/g, " ");
  }, []);

  return (
    <div ref={rootRef} className="not-prose relative my-7">
      <figure {...rest} className={className}>
        {children}
      </figure>
      <CopyCodeControl getText={getText} />
    </div>
  );
}
