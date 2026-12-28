/** @aiPurpose Verify accessibility, intrinsic geometry and canonical SVG identity at the rendering boundary. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LOGO_GRADIENT, LOGO_GRADIENT_ID, LOGO_PLANE_PATHS, LOGO_STROKE_WIDTH, LOGO_VIEW_BOX } from "@xsaas/app/config/constants/logo.ts";

import { AssetView, designAssets, resolveAsset } from "./index";
import { BrandMarkProvider, type BrandMarkGeometry } from "./families/brand-mark";
import type { AssetDefinition, AssetSource } from "./contracts";

const theme = { style: "default", mode: "light" } as const;
const brandGeometry: BrandMarkGeometry = {
  viewBox: LOGO_VIEW_BOX, gradientId: LOGO_GRADIENT_ID, paths: LOGO_PLANE_PATHS,
  strokeWidth: LOGO_STROKE_WIDTH, gradient: LOGO_GRADIENT,
};

describe("asset presentation semantics", () => {
  it("hides an icon when the containing control already supplies its name", () => {
    const asset = resolveAsset({ asset: designAssets.icon.add, theme });
    const html = renderToStaticMarkup(createElement(AssetView, { asset, decorative: true }));
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('role="img"');
  });

  it("exposes a contextual name for an informative icon", () => {
    const asset = resolveAsset({ asset: designAssets.icon.confirm, theme });
    const html = renderToStaticMarkup(createElement(AssetView, { asset, label: "Saved" }));
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Saved"');
    expect(html).not.toContain('aria-hidden="true"');
  });

  it("keeps image layout space and caller-provided alternative text", () => {
    const asset = resolveAsset({ asset: definition({ kind: "image", id: "illustration", src: "/empty.webp",
      origin: "isolated fixture", width: 320, height: 180 }), theme });
    const html = renderToStaticMarkup(createElement(AssetView, { asset, label: "No documents yet" }));
    expect(html).toContain('alt="No documents yet"');
    expect(html).toContain('width="320" height="180"');
    expect(html).toContain('src="/empty.webp"');
  });

  it("gives decorative images an empty alternative, rather than a filename", () => {
    const asset = resolveAsset({ asset: definition({ kind: "image", id: "texture", src: "/texture.webp",
      origin: "isolated fixture", width: 320, height: 180 }), theme });
    expect(renderToStaticMarkup(createElement(AssetView, { asset, decorative: true }))).toContain('alt=""');
  });

  it("renders sprite source and crop together without exposing adjacent cells", () => {
    const asset = resolveAsset({ asset: definition({ kind: "sprite", id: "sheet.confirm", src: "/sheet.svg",
      origin: "isolated fixture", sheetWidth: 96, sheetHeight: 48, x: 48, y: 0, width: 48, height: 48 }), theme });
    const html = renderToStaticMarkup(createElement(AssetView, { asset, label: "Confirmed" }));
    expect(html).toContain('viewBox="48 0 48 48"');
    expect(html).toContain('overflow="hidden"');
    expect(html).toContain('href="/sheet.svg" width="96" height="48"');
    expect(html).toContain('aria-label="Confirmed"');
  });

  it("preserves the canonical Logo's per-instance gradient references", () => {
    const asset = resolveAsset({ asset: designAssets.brand.mark, theme });
    const html = renderToStaticMarkup(
      <BrandMarkProvider geometry={brandGeometry}>
        <div><AssetView asset={asset} decorative /><AssetView asset={asset} decorative /></div>
      </BrandMarkProvider>,
    );
    const ids = [...html.matchAll(/<linearGradient id="([^"]+)"/g)].map((match) => match[1]);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    expect(html).toContain(`url(#${ids[0]})`);
    expect(html).toContain(`url(#${ids[1]})`);
  });
});

function definition(source: AssetSource): AssetDefinition {
  return { name: "fixture.resource", description: "Isolated presentation fixture", kind: source.kind,
    variants: { default: { common: source } } };
}
