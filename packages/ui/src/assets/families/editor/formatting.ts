/** @aiPurpose Bind canonical editor formatting glyphs to semantic resources. */
import { HighlighterIcon as HighlighterIconSource } from "@xsaas/ui/editor/icons/formatting/highlighter-icon.tsx";
import { BoldIcon as BoldIconSource } from "@xsaas/ui/editor/icons/formatting/bold-icon.tsx";
import { Code2Icon as Code2IconSource } from "@xsaas/ui/editor/icons/formatting/code2-icon.tsx";
import { ItalicIcon as ItalicIconSource } from "@xsaas/ui/editor/icons/formatting/italic-icon.tsx";
import { StrikeIcon as StrikeIconSource } from "@xsaas/ui/editor/icons/formatting/strike-icon.tsx";
import { SubscriptIcon as SubscriptIconSource } from "@xsaas/ui/editor/icons/formatting/subscript-icon.tsx";
import { SuperscriptIcon as SuperscriptIconSource } from "@xsaas/ui/editor/icons/formatting/superscript-icon.tsx";
import { UnderlineIcon as UnderlineIconSource } from "@xsaas/ui/editor/icons/formatting/underline-icon.tsx";
import { semanticVector } from "../../vectors/index";

/** @aiPurpose Represent the editor highlighter operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const HighlighterIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.formatting.highlighter", description: "Editor highlighter control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.formatting.highlighter", origin: "@xsaas/ui/editor/icons/formatting/highlighter-icon.tsx", component: HighlighterIconSource,
 } } },
});

/** @aiPurpose Represent the editor bold operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const BoldIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.formatting.bold", description: "Editor bold control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.formatting.bold", origin: "@xsaas/ui/editor/icons/formatting/bold-icon.tsx", component: BoldIconSource,
 } } },
});

/** @aiPurpose Represent the editor code2 operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const Code2Icon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.formatting.code2", description: "Editor code2 control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.formatting.code2", origin: "@xsaas/ui/editor/icons/formatting/code2-icon.tsx", component: Code2IconSource,
 } } },
});

/** @aiPurpose Represent the editor italic operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const ItalicIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.formatting.italic", description: "Editor italic control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.formatting.italic", origin: "@xsaas/ui/editor/icons/formatting/italic-icon.tsx", component: ItalicIconSource,
 } } },
});

/** @aiPurpose Represent the editor strike operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const StrikeIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.formatting.strike", description: "Editor strike control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.formatting.strike", origin: "@xsaas/ui/editor/icons/formatting/strike-icon.tsx", component: StrikeIconSource,
 } } },
});

/** @aiPurpose Represent the editor subscript operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const SubscriptIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.formatting.subscript", description: "Editor subscript control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.formatting.subscript", origin: "@xsaas/ui/editor/icons/formatting/subscript-icon.tsx", component: SubscriptIconSource,
 } } },
});

/** @aiPurpose Represent the editor superscript operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const SuperscriptIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.formatting.superscript", description: "Editor superscript control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.formatting.superscript", origin: "@xsaas/ui/editor/icons/formatting/superscript-icon.tsx", component: SuperscriptIconSource,
 } } },
});

/** @aiPurpose Represent the editor underline operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const UnderlineIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.formatting.underline", description: "Editor underline control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.formatting.underline", origin: "@xsaas/ui/editor/icons/formatting/underline-icon.tsx", component: UnderlineIconSource,
 } } },
});
