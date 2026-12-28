/** @aiPurpose Bind canonical editor content glyphs to semantic resources. */
import { LinkIcon as LinkIconSource } from "@xsaas/ui/editor/icons/content/link-icon.tsx";
import { ImagePlusIcon as ImagePlusIconSource } from "@xsaas/ui/editor/icons/content/image-plus-icon.tsx";
import { AlertCircleIcon as AlertCircleIconSource } from "@xsaas/ui/editor/icons/content/alert-circle-icon.tsx";
import { BlockquoteIcon as BlockquoteIconSource } from "@xsaas/ui/editor/icons/content/blockquote-icon.tsx";
import { CodeBlockIcon as CodeBlockIconSource } from "@xsaas/ui/editor/icons/content/code-block-icon.tsx";
import { HorizontalRuleIcon as HorizontalRuleIconSource } from "@xsaas/ui/editor/icons/content/horizontal-rule-icon.tsx";
import { semanticVector } from "../../vectors/index";

/** @aiPurpose Represent the editor link operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const LinkIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.content.link", description: "Editor link control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.content.link", origin: "@xsaas/ui/editor/icons/content/link-icon.tsx", component: LinkIconSource,
 } } },
});

/** @aiPurpose Represent the editor image-plus operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const ImagePlusIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.content.image-plus", description: "Editor image-plus control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.content.image-plus", origin: "@xsaas/ui/editor/icons/content/image-plus-icon.tsx", component: ImagePlusIconSource,
 } } },
});

/** @aiPurpose Represent the editor alert-circle operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const AlertCircleIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.content.alert-circle", description: "Editor alert-circle control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.content.alert-circle", origin: "@xsaas/ui/editor/icons/content/alert-circle-icon.tsx", component: AlertCircleIconSource,
 } } },
});

/** @aiPurpose Represent the editor blockquote operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const BlockquoteIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.content.blockquote", description: "Editor blockquote control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.content.blockquote", origin: "@xsaas/ui/editor/icons/content/blockquote-icon.tsx", component: BlockquoteIconSource,
 } } },
});

/** @aiPurpose Represent the editor code-block operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const CodeBlockIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.content.code-block", description: "Editor code-block control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.content.code-block", origin: "@xsaas/ui/editor/icons/content/code-block-icon.tsx", component: CodeBlockIconSource,
 } } },
});

/** @aiPurpose Represent the editor horizontal-rule operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const HorizontalRuleIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.content.horizontal-rule", description: "Editor horizontal-rule control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.content.horizontal-rule", origin: "@xsaas/ui/editor/icons/content/horizontal-rule-icon.tsx", component: HorizontalRuleIconSource,
 } } },
});
