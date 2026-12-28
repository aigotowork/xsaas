/** @aiPurpose Bind canonical editor headings glyphs to semantic resources. */
import { HeadingOneIcon as HeadingOneIconSource } from "@xsaas/ui/editor/icons/headings/heading-one-icon.tsx";
import { HeadingTwoIcon as HeadingTwoIconSource } from "@xsaas/ui/editor/icons/headings/heading-two-icon.tsx";
import { HeadingThreeIcon as HeadingThreeIconSource } from "@xsaas/ui/editor/icons/headings/heading-three-icon.tsx";
import { HeadingFourIcon as HeadingFourIconSource } from "@xsaas/ui/editor/icons/headings/heading-four-icon.tsx";
import { HeadingFiveIcon as HeadingFiveIconSource } from "@xsaas/ui/editor/icons/headings/heading-five-icon.tsx";
import { HeadingSixIcon as HeadingSixIconSource } from "@xsaas/ui/editor/icons/headings/heading-six-icon.tsx";
import { HeadingIcon as HeadingIconSource } from "@xsaas/ui/editor/icons/headings/heading-icon.tsx";
import { semanticVector } from "../../vectors/index";

/** @aiPurpose Represent the editor heading-one operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const HeadingOneIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.headings.heading-one", description: "Editor heading-one control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.headings.heading-one", origin: "@xsaas/ui/editor/icons/headings/heading-one-icon.tsx", component: HeadingOneIconSource,
 } } },
});

/** @aiPurpose Represent the editor heading-two operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const HeadingTwoIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.headings.heading-two", description: "Editor heading-two control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.headings.heading-two", origin: "@xsaas/ui/editor/icons/headings/heading-two-icon.tsx", component: HeadingTwoIconSource,
 } } },
});

/** @aiPurpose Represent the editor heading-three operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const HeadingThreeIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.headings.heading-three", description: "Editor heading-three control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.headings.heading-three", origin: "@xsaas/ui/editor/icons/headings/heading-three-icon.tsx", component: HeadingThreeIconSource,
 } } },
});

/** @aiPurpose Represent the editor heading-four operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const HeadingFourIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.headings.heading-four", description: "Editor heading-four control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.headings.heading-four", origin: "@xsaas/ui/editor/icons/headings/heading-four-icon.tsx", component: HeadingFourIconSource,
 } } },
});

/** @aiPurpose Represent the editor heading-five operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const HeadingFiveIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.headings.heading-five", description: "Editor heading-five control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.headings.heading-five", origin: "@xsaas/ui/editor/icons/headings/heading-five-icon.tsx", component: HeadingFiveIconSource,
 } } },
});

/** @aiPurpose Represent the editor heading-six operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const HeadingSixIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.headings.heading-six", description: "Editor heading-six control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.headings.heading-six", origin: "@xsaas/ui/editor/icons/headings/heading-six-icon.tsx", component: HeadingSixIconSource,
 } } },
});

/** @aiPurpose Represent the editor heading operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const HeadingIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.headings.heading", description: "Editor heading control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.headings.heading", origin: "@xsaas/ui/editor/icons/headings/heading-icon.tsx", component: HeadingIconSource,
 } } },
});
