import fs from "node:fs/promises";
import path from "node:path";

import { Resvg } from "@resvg/resvg-js";
import satori from "satori";

/** 1200×630: the size Open Graph, X/Twitter, LinkedIn and Slack all crop well from. */
export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

const PAD_X = 72;
const PAD_TOP = 64;
const PAD_BOTTOM = 56;

const PUBLIC_DIR = path.join(process.cwd(), "public");

/** Product marks; the API reference has none and gets a code glyph. */
const PRODUCT_MARK_FILE: Record<string, string> = {
  "cookie-banner": "images/products/consents.svg",
  analytics: "images/products/analytics.svg",
  shield: "images/products/shield.svg",
  "accounts-sign-in": "images/products/accounts.svg",
};

/** Dark theme tokens from app.css, with the brand gold. */
const C = {
  canvas: "#0f0f11",
  surface: "#17171a",
  line: "#2a2a30",
  fg: "#f4f4f5",
  muted: "#a8a8b0",
  subtle: "#8c8c95",
  accent: "#d6b66b",
  brand: "#c09f53",
};

type Assets = {
  fonts: { name: string; data: Buffer; weight: 400 | 600 | 700; style: "normal" }[];
  marks: Record<string, string>;
  wordmark: string;
};

let assets: Promise<Assets> | null = null;

async function dataUri(rel: string): Promise<string> {
  const buf = await fs.readFile(path.join(PUBLIC_DIR, rel));
  return `data:image/svg+xml;base64,${buf.toString("base64")}`;
}

function loadAssets(): Promise<Assets> {
  assets ??= (async (): Promise<Assets> => {
    const [w400, w600, w700, wordmark, ...markUris] = await Promise.all([
      fs.readFile(path.join(PUBLIC_DIR, "fonts/og/inter-400.ttf")),
      fs.readFile(path.join(PUBLIC_DIR, "fonts/og/inter-600.ttf")),
      fs.readFile(path.join(PUBLIC_DIR, "fonts/og/inter-700.ttf")),
      dataUri("brand/logos/intastellar-new-planet.svg"),
      ...Object.values(PRODUCT_MARK_FILE).map(dataUri),
    ]);
    const marks = Object.fromEntries(Object.keys(PRODUCT_MARK_FILE).map((k, i) => [k, markUris[i]!]));
    return {
      fonts: [
        { name: "Inter", data: w400, weight: 400 as const, style: "normal" as const },
        { name: "Inter", data: w600, weight: 600 as const, style: "normal" as const },
        { name: "Inter", data: w700, weight: 700 as const, style: "normal" as const },
      ],
      marks,
      wordmark,
    };
  })().catch((e) => {
    assets = null;
    throw e;
  });
  return assets!;
}

export type DocOgInput = {
  product: string;
  productTitle: string;
  section: string;
  title: string;
  description?: string;
  /** Shown bottom right, e.g. "Documentation" in the page's language */
  label: string;
};

/** Long titles step down so three lines always fit. */
function titleSize(title: string): number {
  const n = title.length;
  if (n <= 28) return 76;
  if (n <= 48) return 64;
  if (n <= 72) return 54;
  return 46;
}

function CodeGlyph() {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: 52,
        height: 52,
        borderRadius: 12,
        background: C.fg,
        color: C.canvas,
        fontSize: 26,
        fontWeight: 700,
      }}
    >
      {"</>"}
    </div>
  );
}

export async function renderDocOgImage(input: DocOgInput): Promise<Buffer> {
  const svg = await renderDocOgSvg(input);
  return new Resvg(svg, { fitTo: { mode: "width", value: OG_WIDTH } }).render().asPng();
}

export async function renderDocOgSvg(input: DocOgInput): Promise<string> {
  const { fonts, marks, wordmark } = await loadAssets();
  const mark = marks[input.product];

  const svg = await satori(
    <div
      style={{
        // Satori sizes boxes content-box: padding comes on top of width/height.
        width: OG_WIDTH - PAD_X * 2,
        height: OG_HEIGHT - PAD_TOP - PAD_BOTTOM,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: `${PAD_TOP}px ${PAD_X}px ${PAD_BOTTOM}px`,
        background: C.canvas,
        backgroundImage: `radial-gradient(circle at 100% 0%, rgba(192,159,83,0.22) 0%, rgba(192,159,83,0) 55%)`,
        fontFamily: "Inter",
        color: C.fg,
        position: "relative",
      }}
    >
      {/* Product */}
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        {mark ? (
          <img src={mark} height={44} style={{ height: 44 }} />
        ) : input.product === "" ? (
          <img src={wordmark} width={81} height={44} style={{ width: 81, height: 44 }} />
        ) : (
          <CodeGlyph />
        )}
        <div style={{ display: "flex", fontSize: 30, fontWeight: 600, color: C.fg }}>{input.productTitle}</div>
      </div>

      {/* Title block */}
      <div style={{ display: "flex", flexDirection: "column", maxWidth: 1000 }}>
        {input.section ? (
        <div
          style={{
            display: "flex",
            fontSize: 22,
            fontWeight: 600,
            letterSpacing: 3,
            textTransform: "uppercase",
            color: C.accent,
          }}
        >
          {input.section}
        </div>
        ) : null}
        <div
          style={{
            display: "block",
            marginTop: input.section ? 18 : 0,
            fontSize: titleSize(input.title),
            fontWeight: 700,
            lineHeight: 1.08,
            letterSpacing: -1.5,
            color: C.fg,
            lineClamp: 3,
          }}
        >
          {input.title}
        </div>
        {input.description ? (
          <div
            style={{
              display: "block",
              marginTop: 24,
              fontSize: 28,
              lineHeight: 1.4,
              color: C.muted,
              lineClamp: 2,
            }}
          >
            {input.description}
          </div>
        ) : null}
      </div>

      {/* Footer */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingTop: 28,
          borderTop: `1px solid ${C.line}`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {/* The SVG declares width/height 100%, so it needs explicit pixels (viewBox ≈ 1.83:1). */}
          <img src={wordmark} width={55} height={30} style={{ width: 55, height: 30 }} />
          <div style={{ display: "flex", fontSize: 24, fontWeight: 600, color: C.fg }}>Intastellar Developers</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 24, color: C.subtle }}>
          <div style={{ display: "flex" }}>{input.label}</div>
          <div style={{ display: "flex", width: 6, height: 6, borderRadius: 3, background: C.brand }} />
          <div style={{ display: "flex", color: C.fg, fontWeight: 600 }}>inta.dev</div>
        </div>
      </div>

      {/* Brand rule along the bottom edge */}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 6, background: C.brand, display: "flex" }} />
    </div>,
    { width: OG_WIDTH, height: OG_HEIGHT, fonts },
  );
  return svg;
}
