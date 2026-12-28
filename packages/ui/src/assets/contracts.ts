/** @aiPurpose Define semantic resource bindings independently of a theme provider or browser host. */
import type { ComponentType, SVGProps } from "react";

export interface AssetTheme {
  readonly style: string;
  readonly mode: "light" | "dark";
}

export interface VectorAssetSource extends AssetSourceMetadata {
  readonly kind: "vector";
  readonly component: ComponentType<SVGProps<SVGSVGElement>>;
}

export interface ImageAssetSource extends AssetSourceMetadata {
  readonly kind: "image";
  readonly src: string;
  readonly width: number;
  readonly height: number;
}

export interface SpriteAssetSource extends AssetSourceMetadata {
  readonly kind: "sprite";
  readonly src: string;
  readonly sheetWidth: number;
  readonly sheetHeight: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type AssetSource = VectorAssetSource | ImageAssetSource | SpriteAssetSource;

interface AssetVariants<Source extends AssetSource = AssetSource> {
  readonly common?: Source;
  readonly light?: Source;
  readonly dark?: Source;
}

export interface AssetDefinition<Source extends AssetSource = AssetSource> {
  readonly name: string;
  readonly description: string;
  readonly kind: Source["kind"];
  readonly variants: Readonly<Record<string, Readonly<AssetVariants<Source>>>>;
  // Omit for resources that must never inherit another style's artwork, such as a distinct brand.
  readonly fallbackStyle?: string;
}

export interface ResolvedAsset {
  readonly name: string;
  readonly source: AssetSource;
  readonly requestedTheme: Readonly<AssetTheme>;
  readonly matchedTheme: Readonly<{ style: string; mode: AssetTheme["mode"] | "common" }>;
}

interface AssetSourceMetadata {
  readonly id: string;
  readonly origin: string;
  readonly license?: string;
}
