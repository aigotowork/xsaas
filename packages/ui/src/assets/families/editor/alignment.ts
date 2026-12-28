/** @aiPurpose Bind canonical editor alignment glyphs to semantic resources. */
import { AlignCenterIcon as AlignCenterIconSource } from "@xsaas/ui/editor/icons/alignment/align-center-icon.tsx";
import { AlignJustifyIcon as AlignJustifyIconSource } from "@xsaas/ui/editor/icons/alignment/align-justify-icon.tsx";
import { AlignLeftIcon as AlignLeftIconSource } from "@xsaas/ui/editor/icons/alignment/align-left-icon.tsx";
import { AlignRightIcon as AlignRightIconSource } from "@xsaas/ui/editor/icons/alignment/align-right-icon.tsx";
import { semanticVector } from "../../vectors/index";

/** @aiPurpose Represent the editor align-center operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const AlignCenterIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.alignment.align-center", description: "Editor align-center control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.alignment.align-center", origin: "@xsaas/ui/editor/icons/alignment/align-center-icon.tsx", component: AlignCenterIconSource,
 } } },
});

/** @aiPurpose Represent the editor align-justify operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const AlignJustifyIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.alignment.align-justify", description: "Editor align-justify control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.alignment.align-justify", origin: "@xsaas/ui/editor/icons/alignment/align-justify-icon.tsx", component: AlignJustifyIconSource,
 } } },
});

/** @aiPurpose Represent the editor align-left operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const AlignLeftIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.alignment.align-left", description: "Editor align-left control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.alignment.align-left", origin: "@xsaas/ui/editor/icons/alignment/align-left-icon.tsx", component: AlignLeftIconSource,
 } } },
});

/** @aiPurpose Represent the editor align-right operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const AlignRightIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.alignment.align-right", description: "Editor align-right control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.alignment.align-right", origin: "@xsaas/ui/editor/icons/alignment/align-right-icon.tsx", component: AlignRightIconSource,
 } } },
});
