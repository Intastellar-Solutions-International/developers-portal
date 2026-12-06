import type { ComponentPropsWithoutRef } from "react";
import { Link } from "react-router";

import type { RelatedLink } from "~/lib/docs.server";
import { ArrowRightIcon } from "~/components/ui/icons";
import { useI18n, useLocalizedHref } from "~/providers/i18n-provider";

function RelatedInternalLink(
  props: ComponentPropsWithoutRef<"a"> & { href: string },
) {
  const { href, children, ...rest } = props;
  const to = useLocalizedHref(href);
  return (
    <Link to={to} {...rest}>
      {children}
    </Link>
  );
}

function RelatedAnchor(props: ComponentPropsWithoutRef<"a">) {
  const { href, children, ...rest } = props;
  if (href?.startsWith("/")) {
    return (
      <RelatedInternalLink href={href} {...rest}>
        {children}
      </RelatedInternalLink>
    );
  }
  const isExternal = href?.startsWith("http");
  return (
    <a
      href={href}
      {...rest}
      {...(isExternal
        ? { target: "_blank", rel: "noreferrer noopener" }
        : {})}
    >
      {children}
    </a>
  );
}

export function RelatedLinks({ items }: { items: RelatedLink[] | undefined }) {
  const { t } = useI18n();
  const list = items ?? [];
  if (list.length === 0) return null;

  return (
    <nav
      className="not-prose mt-14"
      aria-label={t("docs.relatedHeading")}
    >
      <h2 className="eyebrow">{t("docs.relatedHeading")}</h2>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {list.map((item) => (
          <li key={`${item.href}-${item.title}`}>
            <RelatedAnchor
              href={item.href}
              className="card-interactive group flex h-full items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-fg hover:border-brand/50"
            >
              <span className="min-w-0">{item.title}</span>
              <ArrowRightIcon className="shrink-0 text-fg-faint transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
            </RelatedAnchor>
          </li>
        ))}
      </ul>
    </nav>
  );
}
