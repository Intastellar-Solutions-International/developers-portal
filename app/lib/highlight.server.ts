import { codeToHtml } from "shiki";

/** Same dual themes as rehype-pretty-code in `mdx.server.ts`, so `.shiki` spans share the docs CSS. */
const THEMES = { light: "github-light", dark: "github-dark" } as const;

const cache = new Map<string, Promise<string>>();

/**
 * Server-side syntax highlighting for snippets rendered outside MDX (e.g. the home page).
 * Results are cached per process — inputs are static strings from the codebase.
 */
export function highlightCode(code: string, lang: string): Promise<string> {
  const key = `${lang}\u0000${code}`;
  let html = cache.get(key);
  if (!html) {
    html = codeToHtml(code, { lang, themes: THEMES, defaultColor: false });
    cache.set(key, html);
  }
  return html;
}
