/** @aiPurpose Resolve resource variables with explicit, mode-preserving theme inheritance. */
import type { AssetDefinition, AssetSource, AssetTheme, ImageAssetSource, ResolvedAsset, SpriteAssetSource } from "./contracts";

/** @aiPurpose Select a compatible resource or fail visibly.
 * @aiUsage Pass a semantic asset definition and the owning system's explicit theme. */
export function resolveAsset({
  asset,
  theme,
}: {
  asset: AssetDefinition;
  theme: Readonly<AssetTheme>;
}): ResolvedAsset {
  const styles = theme.style === asset.fallbackStyle || !asset.fallbackStyle
    ? [theme.style]
    : [theme.style, asset.fallbackStyle];

  for (const style of styles) {
    const variants = Object.hasOwn(asset.variants, style) ? asset.variants[style] : undefined;
    const mode = variants?.[theme.mode] ? theme.mode : "common";
    const source = variants?.[mode];
    if (source) {
      validateSource({ source, asset });
      return { name: asset.name, source, requestedTheme: { ...theme }, matchedTheme: { style, mode } };
    }
  }

  throw new Error(`Missing asset "${asset.name}" for ${theme.style}/${theme.mode}.`);
}

/** @aiPurpose Project one image resource to a CSS URL without duplicating its path.
 * @aiUsage Assign the result to a scoped decorative background or mask variable. */
export function assetCssUrl({ source }: { source: ImageAssetSource }): string {
  const escaped = source.src.replaceAll("\\", "\\\\").replaceAll('"', '\\"')
    .replaceAll("\n", "\\a ").replaceAll("\r", "\\d ").replaceAll("\f", "\\c ");
  return `url("${escaped}")`;
}

function validateSource({ source, asset }: { source: AssetSource; asset: AssetDefinition }): void {
  if (source.kind !== asset.kind) {
    throw new Error(`Asset "${asset.name}" expects ${asset.kind}, received ${source.kind}.`);
  }
  if (source.kind === "vector") {
    return;
  }

  const positiveDimensions = [source.width, source.height].every((value) => Number.isFinite(value) && value > 0);
  if (!source.src || !positiveDimensions) {
    throw new Error(`Asset "${asset.name}" needs a source and positive intrinsic dimensions.`);
  }

  if (source.kind === "sprite" && !isSpriteCropWithinSheet(source)) {
    throw new Error(`Asset "${asset.name}" has a crop outside its sprite sheet.`);
  }
}

function isSpriteCropWithinSheet(source: SpriteAssetSource): boolean {
  return [source.x, source.y, source.sheetWidth, source.sheetHeight].every(Number.isFinite)
    && source.x >= 0 && source.y >= 0
    && source.x + source.width <= source.sheetWidth && source.y + source.height <= source.sheetHeight;
}
