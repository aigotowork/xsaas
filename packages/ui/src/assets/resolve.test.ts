/** @aiPurpose Check theme obligations, forbidden substitutions and source geometry contracts. */
import { describe, expect, it } from "vitest";

import type { AssetDefinition, AssetTheme, ImageAssetSource, SpriteAssetSource } from "./contracts";
import { assetCssUrl, designAssets, resolveAsset } from "./index";

const light: ImageAssetSource = {
  kind: "image", id: "default-light", origin: "isolated test fixture", src: "/light.webp", width: 200, height: 100,
};
const dark: ImageAssetSource = { ...light, id: "default-dark", src: "/dark.webp" };
const shared: ImageAssetSource = { ...light, id: "style-common", src: "/common.webp" };
const exact: ImageAssetSource = { ...light, id: "style-dark", src: "/style-dark.webp" };
const asset: AssetDefinition<ImageAssetSource> = {
  name: "illustration.empty", description: "Illustrates an empty result.", kind: "image",
  fallbackStyle: "default", variants: { default: { light, dark }, geometric: { dark: exact, common: shared }, partial: { light: shared } },
};

describe("semantic asset resolution", () => {
  // Each row is a supported theme obligation, independent of rendering or an implementation branch.
  it.each([
    { style: "default", mode: "light", expected: light.id, matchStyle: "default", matchMode: "light" },
    { style: "default", mode: "dark", expected: dark.id, matchStyle: "default", matchMode: "dark" },
    { style: "geometric", mode: "light", expected: shared.id, matchStyle: "geometric", matchMode: "common" },
    { style: "geometric", mode: "dark", expected: exact.id, matchStyle: "geometric", matchMode: "dark" },
    { style: "unbound", mode: "dark", expected: dark.id, matchStyle: "default", matchMode: "dark" },
    { style: "partial", mode: "light", expected: shared.id, matchStyle: "partial", matchMode: "light" },
    { style: "partial", mode: "dark", expected: dark.id, matchStyle: "default", matchMode: "dark" },
  ] as const)("resolves $style/$mode with documented inheritance", ({ style, mode, expected, matchStyle, matchMode }) => {
    const result = resolveAsset({ asset, theme: { style, mode } });
    expect(result.source.id).toBe(expected);
    expect(result.requestedTheme).toEqual({ style, mode });
    expect(result.matchedTheme).toEqual({ style: matchStyle, mode: matchMode });
  });

  it("uses an explicitly mode-independent fallback when the selected style is absent", () => {
    const definition: AssetDefinition = { ...asset, variants: { default: { common: shared } } };
    expect(resolveAsset({ asset: definition, theme: { style: "unbound", mode: "dark" } }).source.id).toBe(shared.id);
  });

  it("does not substitute a light image for a missing dark variant", () => {
    const definition: AssetDefinition = { ...asset, variants: { default: { light } } };
    expect(() => resolveAsset({ asset: definition, theme: { style: "default", mode: "dark" } })).toThrow(
      /illustration\.empty.*default\/dark/,
    );
  });

  it("does not mix independent brand styles without an explicit fallback", () => {
    expect(() => resolveAsset({ asset: designAssets.brand.mark, theme: { style: "other-brand", mode: "light" } }))
      .toThrow(/brand\.mark/);
  });

  it("allows two canvases to resolve independently without changing the input theme", () => {
    const theme: AssetTheme = Object.freeze({ style: "default", mode: "light" });
    const first = resolveAsset({ asset, theme });
    const second = resolveAsset({ asset, theme: { style: "geometric", mode: "dark" } });
    expect(first.source.id).toBe(light.id);
    expect(second.source.id).toBe(exact.id);
    expect(theme).toEqual({ style: "default", mode: "light" });
  });

  it("does not treat inherited object properties as registered styles", () => {
    const definition: AssetDefinition = { ...asset, fallbackStyle: undefined };
    expect(() => resolveAsset({ asset: definition, theme: { style: "toString", mode: "light" } })).toThrow(/Missing asset/);
  });

  it("rejects a resource kind change across themes", () => {
    const definition: AssetDefinition = { ...asset, kind: "vector" };
    expect(() => resolveAsset({ asset: definition, theme: { style: "default", mode: "light" } })).toThrow(/expects vector/);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])("rejects invalid intrinsic width %s", (width) => {
    const definition: AssetDefinition = { ...asset, variants: { default: { common: { ...light, width } } } };
    expect(() => resolveAsset({ asset: definition, theme: { style: "default", mode: "light" } })).toThrow(/intrinsic dimensions/);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])("rejects invalid intrinsic height %s", (height) => {
    const definition: AssetDefinition = { ...asset, variants: { default: { common: { ...light, height } } } };
    expect(() => resolveAsset({ asset: definition, theme: { style: "default", mode: "light" } })).toThrow(/intrinsic dimensions/);
  });

  it("rejects a missing image source even when its dimensions are valid", () => {
    const definition: AssetDefinition = { ...asset, variants: { default: { common: { ...light, src: "" } } } };
    expect(() => resolveAsset({ asset: definition, theme: { style: "default", mode: "light" } })).toThrow(/needs a source/);
  });
});

describe("sprite and CSS projection contracts", () => {
  const sprite: SpriteAssetSource = {
    kind: "sprite", id: "status-sheet.confirm", origin: "isolated test fixture", src: "/sprite.svg",
    sheetWidth: 80, sheetHeight: 40, x: 40, y: 0, width: 40, height: 40,
  };

  it("accepts a crop ending exactly at the sheet boundary", () => {
    const definition: AssetDefinition = { name: "sprite.confirm", description: "Confirmation", kind: "sprite",
      variants: { default: { common: sprite } } };
    expect(resolveAsset({ asset: definition, theme: { style: "default", mode: "dark" } }).source).toEqual(sprite);
  });

  it.each([{ x: -1 }, { y: -1 }, { x: 41 }, { sheetHeight: 39 }, { sheetWidth: Number.NaN }])(
    "rejects a crop outside its sheet: %j", (change) => {
      const definition: AssetDefinition = { name: "sprite.confirm", description: "Confirmation", kind: "sprite",
        variants: { default: { common: { ...sprite, ...change } } } };
      expect(() => resolveAsset({ asset: definition, theme: { style: "default", mode: "light" } })).toThrow(/crop/);
    },
  );

  it("quotes CSS URLs rather than treating filenames as CSS syntax", () => {
    expect(assetCssUrl({ source: { ...light, src: '/image (draft)".webp' } })).toBe('url("/image (draft)\\".webp")');
  });
});
