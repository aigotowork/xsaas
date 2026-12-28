/** @aiPurpose Reference canonical brand artwork without creating another geometry or export source. */
import { BrandMarkSource } from "./brand-mark";
import { semanticVector } from "../vectors/index";

import type { AssetDefinition, VectorAssetSource } from "../contracts";

const mark: VectorAssetSource = {
  kind: "vector", id: "brand.mark", component: BrandMarkSource, origin: "src/constants/logo.ts → families/brand-mark.tsx",
};

/** @aiPurpose Preserve brand identity and explicitly supported style bindings.
 * @aiUsage Resolve the product mark without importing application configuration; custom styles need explicit bindings. */
export const brandAssets = {
  mark: {
    name: "brand.mark", description: "The canonical product mark; independent brand styles need explicit bindings.",
    kind: "vector", variants: { default: { common: mark } },
  },
} as const satisfies Record<string, AssetDefinition<VectorAssetSource>>;

/** @aiPurpose Present the canonical product brand resource without exposing its physical component path.
 * @aiUsage Preserve the surrounding localized brand/link name; pass the explicit host theme when needed. */
export const ProductBrandMark = /* @__PURE__ */ semanticVector(brandAssets.mark);
