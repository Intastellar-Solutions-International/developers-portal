import type { ComponentPropsWithoutRef } from "react";
import { Link } from "react-router";

import { CodeGroup } from "~/components/code-group";
import { LogoWall, ReadingPath } from "~/components/mdx-blocks";
import { MdxPrettyCodeFigure } from "~/components/mdx-pretty-code-figure";
import { useLocalizedHref } from "~/providers/i18n-provider";

function MdxInternalLink(props: ComponentPropsWithoutRef<"a">) {
  const { href, children, ...rest } = props;
  const to = useLocalizedHref(href ?? "/");
  return (
    <Link to={to} {...rest}>
      {children}
    </Link>
  );
}

export const mdxComponents = {
  figure: MdxPrettyCodeFigure,
  ReadingPath,
  LogoWall,
  CodeGroup,
  /** Bordered, horizontally scrollable frame so wide tables never break the article column. */
  table: (props: ComponentPropsWithoutRef<"table">) => (
    <div className="docs-table-wrap">
      <table {...props} />
    </div>
  ),
  a: (props: ComponentPropsWithoutRef<"a">) => {
    const { href, children, ...rest } = props;
    /** Static files from `public/` (e.g. `/openapi/status.openapi.json`) are not routes: no locale prefix, full page load. */
    const isStaticFile = /^\/(?:[^?#]*\/)?[^/?#]+\.[a-z0-9]+(?:[?#]|$)/i.test(href ?? "");
    if (href?.startsWith("/") && !isStaticFile) {
      return (
        <MdxInternalLink href={href} {...rest}>
          {children}
        </MdxInternalLink>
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
  },
} as const;
