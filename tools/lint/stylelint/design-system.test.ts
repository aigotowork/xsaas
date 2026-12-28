/** @aiPurpose Check design-value literals and semantic media binding policies at the CSS parser boundary. */
import { describe, expect, it } from "vitest";
import stylelint from "stylelint";
import scss from "postcss-scss";
import plugin from "./design-system.mjs";

describe("semantic style values", () => {
  it.each([
    "gap: var(--control-gap)",
    "border: var(--border-width) solid var(--border)",
    "width: 100%; min-width: 0; grid-template-columns: minmax(0, 1fr)",
    "width: 100vw; min-height: 100dvh",
    "grid-column: 1 / -1; grid-row: 2 / span 3",
    "opacity: 1; transform: scale(1); flex: 1 0 auto",
    "transform: translateY(calc(-1 * var(--offset)))",
    "content: '12px #fff'; background-image: var(--asset-icon)",
    "gap: theme.$control-gap",
  ])("accepts token references or structural values: %s", async (declaration) => {
    expect(await warnings({ code: `.component { ${declaration}; }` })).toEqual([]);
  });

  it.each([
    "gap: 12px", "font-size: 1rem", "font-weight: 600", "line-height: 1.5",
    "border: 1px solid var(--border)", "color: #fff", "color: oklch(1 0 0)",
    "padding: var(--padding, 12px)", "width: calc(100% - 12px)",
    "--private-gap: 12px", "grid-template-columns: 1fr 3fr",
  ])("reports design literals including fallbacks and local variables: %s", async (declaration) => {
    expect(await warnings({ code: `.component { ${declaration}; }` })).toHaveLength(1);
  });

  it("allows definitions only in token declarations, not ordinary rules in a token file", async () => {
    expect(await warnings({ code: ":root { --space: 12px; $compact: 575px; }", filename: "local.tokens.scss" })).toEqual([]);
    expect(await warnings({ code: ".button { padding: 12px; }", filename: "local.tokens.scss" })).toHaveLength(1);
    expect(await warnings({ code: ":root { --primary: #fff; }", filename: "ocean.theme.css" })).toEqual([]);
  });

  it("checks responsive conditions while accepting build-time Sass breakpoints", async () => {
    expect(await warnings({ code: "@media (max-width: 575px) { .a { padding: 0; } }" })).toHaveLength(1);
    expect(await warnings({ code: "@media (max-width: breakpoints.$compact) { .a { padding: 0; } }" })).toEqual([]);
  });

  it.each([
    "position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%)",
    "position: absolute; left: 50%; transform: translateX(-50%)",
    "position: absolute; top: 50%; transform: translateY(-50%)",
  ])("accepts paired absolute centering geometry: %s", async (declaration) => {
    expect(await warnings({ code: `.control { ${declaration}; }` })).toEqual([]);
  });

  it.each([
    "width: 50%",
    "position: absolute; left: 12px; transform: translateX(-50%)",
    "position: absolute; left: 50%; transform: translateX(4px)",
    "position: absolute; transform: translate(-50%, -50%)",
    "position: relative; left: 50%; top: 50%; transform: translate(-50%, -50%)",
    "position: absolute; left: 50%; top: 50%; transform: translate(4px, -4px)",
    "position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%) rotate(45deg)",
    "position: absolute; left: 50%; transform: translateX(-50%); transform: translateX(4px)",
  ])("keeps design values and unpaired transforms visible: %s", async (declaration) => {
    expect((await warnings({ code: `.control { ${declaration}; }` })).length).toBeGreaterThan(0);
  });

  it("does not infer centering across separate rules or exempt sibling design values", async () => {
    expect((await warnings({ code: ".control { position: absolute; left: 50%; } .other { transform: translateX(-50%); }" })).length).toBeGreaterThan(0);
    expect(await warnings({ code: ".control { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: 50%; }" })).toHaveLength(1);
  });
});

async function warnings({ code, filename = "component.scss" }: { code: string; filename?: string }) {
  const { results } = await stylelint.lint({
    code, codeFilename: filename, customSyntax: scss,
    config: { plugins: [...plugin], rules: {
      "design-system/no-magic-values": true,
      "design-system/require-semantic-assets": true,
    } },
  });
  return results.flatMap((result) => result.warnings);
}

describe("themeable media references", () => {
  it.each([
    ".banner { background-image: var(--asset-landing-banner); }",
    ".editor { mask: var(--asset-list-marker); }",
    ".sprite { mask: url(#check); }",
    "@font-face { font-family: 'Brand'; src: url('/fonts/brand.woff2') format('woff2'); }",
  ])("accepts semantic references and resource-local fragments: %s", async (code) => {
    expect(await warnings({ code })).toEqual([]);
  });

  it.each([
    ".banner { background-image: url('/images/hero.webp'); }",
    ".editor { mask: url(data:image/svg+xml,%3Csvg%3E); }",
    ".banner { --hero-image: url('/images/hero.svg'); }",
    ".banner { background-image: image-set(url('/images/hero.webp')); }",
    ".banner { background-image: image-set('/images/hero.webp'); }",
    ".banner { background-image: var(--asset-hero, url('/fallback.webp')); }",
  ])("warns on an unbound media URL: %s", async (code) => {
    expect((await warnings({ code })).map(({ text }) => text)).toEqual([
      expect.stringContaining("semantic --asset-* variable"),
    ]);
  });

  it("permits physical URLs only as semantic variables in an asset family or theme", async () => {
    for (const filename of [
      "src/design-system/themes/ocean.theme.css",
      "src/design-system/assets/families/marketing.assets.scss",
    ]) {
      expect(await warnings({ code: ":root { --asset-hero: url('/images/hero.webp'); }", filename })).toEqual([]);
      expect(await warnings({ code: ":root { background-image: url('/images/hero.webp'); }", filename })).toHaveLength(1);
      expect(await warnings({ code: ":root { --hero-image: url('/images/hero.webp'); }", filename })).toHaveLength(1);
    }
  });
});
