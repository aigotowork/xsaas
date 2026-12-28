/** @aiPurpose Bind canonical editor navigation glyphs to semantic resources. */
import { ChevronDownIcon as ChevronDownIconSource } from "@xsaas/ui/editor/icons/navigation/chevron-down-icon.tsx";
import { semanticVector } from "../../vectors/index";

/** @aiPurpose Represent the editor chevron-down operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const ChevronDownIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.navigation.chevron-down", description: "Editor chevron-down control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.navigation.chevron-down", origin: "@xsaas/ui/editor/icons/navigation/chevron-down-icon.tsx", component: ChevronDownIconSource,
 } } },
});
