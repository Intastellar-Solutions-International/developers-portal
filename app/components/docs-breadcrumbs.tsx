import type { ReactNode } from "react";
import { Link } from "react-router";

import { ChevronRightIcon } from "~/components/ui/icons";
import type { BreadcrumbItem } from "~/lib/docs.server";

export function DocsBreadcrumbs({
  items,
  className,
  toolbar,
}: {
  items: BreadcrumbItem[] | undefined;
  /** Extra classes on the inner `<nav>` (outer row owns vertical spacing; `mb-0` is always applied). */
  className?: string;
  /** Optional right column (e.g. save-to-profile control). Root is always a layout `div` so SSR and hydration stay aligned. */
  toolbar?: ReactNode;
}) {
  const list = items ?? [];
  const hasItems = list.length > 0;
  if (!hasItems && (toolbar == null || toolbar === false)) return null;

  return (
    <div className="not-prose mb-8 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 flex-1">
        {hasItems ? (
          <nav
            className={`text-[13px] text-fg-subtle mb-0${className ? ` ${className}` : ""}`}
            aria-label="Breadcrumb"
          >
            <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              {list.map((item, i) => {
                const last = i === list.length - 1;
                return (
                  <li
                    key={`${item.label}-${i}`}
                    className="flex items-center gap-1.5"
                  >
                    {i > 0 ? (
                      <ChevronRightIcon className="size-3.5 text-fg-faint" />
                    ) : null}
                    {item.href && !last ? (
                      <Link
                        to={item.href}
                        className="transition-colors hover:text-fg"
                      >
                        {item.label}
                      </Link>
                    ) : (
                      <span
                        className={
                          last
                            ? "font-medium text-fg-soft"
                            : undefined
                        }
                        aria-current={last ? "page" : undefined}
                      >
                        {item.label}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </nav>
        ) : null}
      </div>
      <div className="shrink-0">{toolbar}</div>
    </div>
  );
}
