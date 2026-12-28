/** @aiPurpose Bind canonical editor commands glyphs to semantic resources. */
import { CopyIcon as CopyIconSource } from "@xsaas/ui/editor/icons/commands/copy-icon.tsx";
import { CheckIcon as CheckIconSource } from "@xsaas/ui/editor/icons/commands/check-icon.tsx";
import { BanIcon as BanIconSource } from "@xsaas/ui/editor/icons/commands/ban-icon.tsx";
import { CornerDownLeftIcon as CornerDownLeftIconSource } from "@xsaas/ui/editor/icons/commands/corner-down-left-icon.tsx";
import { ExternalLinkIcon as ExternalLinkIconSource } from "@xsaas/ui/editor/icons/commands/external-link-icon.tsx";
import { TrashIcon as TrashIconSource } from "@xsaas/ui/editor/icons/commands/trash-icon.tsx";
import { Redo2Icon as Redo2IconSource } from "@xsaas/ui/editor/icons/commands/redo2-icon.tsx";
import { Undo2Icon as Undo2IconSource } from "@xsaas/ui/editor/icons/commands/undo2-icon.tsx";
import { semanticVector } from "../../vectors/index";

/** @aiPurpose Represent the editor copy operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const CopyIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.commands.copy", description: "Editor copy control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.commands.copy", origin: "@xsaas/ui/editor/icons/commands/copy-icon.tsx", component: CopyIconSource,
 } } },
});

/** @aiPurpose Represent the editor check operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const CheckIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.commands.check", description: "Editor check control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.commands.check", origin: "@xsaas/ui/editor/icons/commands/check-icon.tsx", component: CheckIconSource,
 } } },
});

/** @aiPurpose Represent the editor ban operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const BanIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.commands.ban", description: "Editor ban control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.commands.ban", origin: "@xsaas/ui/editor/icons/commands/ban-icon.tsx", component: BanIconSource,
 } } },
});

/** @aiPurpose Represent the editor corner-down-left operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const CornerDownLeftIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.commands.corner-down-left", description: "Editor corner-down-left control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.commands.corner-down-left", origin: "@xsaas/ui/editor/icons/commands/corner-down-left-icon.tsx", component: CornerDownLeftIconSource,
 } } },
});

/** @aiPurpose Represent the editor external-link operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const ExternalLinkIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.commands.external-link", description: "Editor external-link control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.commands.external-link", origin: "@xsaas/ui/editor/icons/commands/external-link-icon.tsx", component: ExternalLinkIconSource,
 } } },
});

/** @aiPurpose Represent the editor trash operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const TrashIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.commands.trash", description: "Editor trash control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.commands.trash", origin: "@xsaas/ui/editor/icons/commands/trash-icon.tsx", component: TrashIconSource,
 } } },
});

/** @aiPurpose Represent the editor redo2 operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const Redo2Icon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.commands.redo2", description: "Editor redo2 control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.commands.redo2", origin: "@xsaas/ui/editor/icons/commands/redo2-icon.tsx", component: Redo2IconSource,
 } } },
});

/** @aiPurpose Represent the editor undo2 operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const Undo2Icon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.commands.undo2", description: "Editor undo2 control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.commands.undo2", origin: "@xsaas/ui/editor/icons/commands/undo2-icon.tsx", component: Undo2IconSource,
 } } },
});
