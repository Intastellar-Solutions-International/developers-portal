import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import { ArrowRightIcon } from "~/components/ui/icons";
import { useLocalizedHref } from "~/providers/i18n-provider";

type PathStep = { href: string; label: string };

function PathStepLink({ step, index }: { step: PathStep; index: number }) {
  const to = useLocalizedHref(step.href);
  return (
    <Link
      to={to}
      className="group flex h-full items-center gap-3 rounded-lg border border-line bg-surface px-3.5 py-3 transition-colors hover:border-brand/50"
    >
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold tabular-nums text-accent">
        {index + 1}
      </span>
      <span className="min-w-0 flex-1 text-sm font-semibold text-fg">{step.label}</span>
      <ArrowRightIcon className="shrink-0 text-fg-faint transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
    </Link>
  );
}

/**
 * Suggested reading order, e.g. “Start here: Quickstart → How it works → …”.
 *
 * ```mdx
 * <ReadingPath title="Start here" note="~5 min to install" steps={[{ href: "/docs/…", label: "Quickstart" }]} />
 * ```
 */
export function ReadingPath({
  title,
  note,
  steps,
}: {
  title: string;
  note?: string;
  steps: PathStep[];
}) {
  return (
    <section className="not-prose my-8 rounded-xl border border-line bg-surface-muted p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="eyebrow">{title}</h2>
        {note ? <p className="text-sm text-fg-subtle">{note}</p> : null}
      </div>
      <ol className="mt-4 grid gap-2.5 sm:grid-cols-2">
        {steps.map((step, i) => (
          <li key={step.href}>
            <PathStepLink step={step} index={i} />
          </li>
        ))}
      </ol>
    </section>
  );
}

type Logo = { href: string; src: string; alt: string };

function LogoTile({ logo }: { logo: Logo }) {
  /** Third-party logo URLs move; drop the tile instead of showing a broken image. */
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  /** An SSR-rendered image can fail before hydration attaches `onError`; check its state on mount. */
  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth === 0) setFailed(true);
  }, []);
  if (failed) return null;
  return (
    <li>
      <a
        href={logo.href}
        target="_blank"
        rel="noreferrer noopener"
        title={logo.alt}
        className="flex h-16 items-center justify-center rounded-lg border border-line bg-white px-4 transition-[border-color,box-shadow] hover:border-line-strong hover:shadow-card dark:border-transparent"
      >
        <img
          ref={imgRef}
          src={logo.src}
          alt={logo.alt}
          loading="lazy"
          className="max-h-9 w-full object-contain"
          onError={() => setFailed(true)}
        />
      </a>
    </li>
  );
}

/** Customer logo grid. Tiles stay white in both themes so brand-colored logos keep their contrast. */
export function LogoWall({ logos }: { logos: Logo[] }) {
  return (
    <ul className="not-prose my-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
      {logos.map((logo) => (
        <LogoTile key={logo.href} logo={logo} />
      ))}
    </ul>
  );
}
