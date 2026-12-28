/** @aiPurpose Expose semantic references to existing resources while retaining their canonical owners. */
import { brandAssets } from "./families/brand";
import { iconAssets } from "./families/icons";

/** @aiPurpose Bind initial semantic slots to existing artwork; exclude experimental style families.
 * @aiUsage Resolve a reference such as designAssets.icon.add using the current theme. */
export const designAssets = {
  icon: iconAssets,
  brand: brandAssets,
} as const;
