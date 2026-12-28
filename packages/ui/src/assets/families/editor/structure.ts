/** @aiPurpose Bind canonical editor structure glyphs to semantic resources. */
import { ListIcon as ListIconSource } from "@xsaas/ui/editor/icons/structure/list-icon.tsx";
import { ListOrderedIcon as ListOrderedIconSource } from "@xsaas/ui/editor/icons/structure/list-ordered-icon.tsx";
import { ListTodoIcon as ListTodoIconSource } from "@xsaas/ui/editor/icons/structure/list-todo-icon.tsx";
import { TableIcon as TableIconSource } from "@xsaas/ui/editor/icons/structure/table-icon.tsx";
import { TableRowPlusIcon as TableRowPlusIconSource } from "@xsaas/ui/editor/icons/structure/table-row-plus-icon.tsx";
import { TableColumnPlusIcon as TableColumnPlusIconSource } from "@xsaas/ui/editor/icons/structure/table-column-plus-icon.tsx";
import { semanticVector } from "../../vectors/index";

/** @aiPurpose Represent the editor list operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const ListIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.structure.list", description: "Editor list control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.structure.list", origin: "@xsaas/ui/editor/icons/structure/list-icon.tsx", component: ListIconSource,
 } } },
});

/** @aiPurpose Represent the editor list-ordered operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const ListOrderedIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.structure.list-ordered", description: "Editor list-ordered control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.structure.list-ordered", origin: "@xsaas/ui/editor/icons/structure/list-ordered-icon.tsx", component: ListOrderedIconSource,
 } } },
});

/** @aiPurpose Represent the editor list-todo operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const ListTodoIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.structure.list-todo", description: "Editor list-todo control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.structure.list-todo", origin: "@xsaas/ui/editor/icons/structure/list-todo-icon.tsx", component: ListTodoIconSource,
 } } },
});

/** @aiPurpose Represent the editor table operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const TableIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.structure.table", description: "Editor table control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.structure.table", origin: "@xsaas/ui/editor/icons/structure/table-icon.tsx", component: TableIconSource,
 } } },
});

/** @aiPurpose Represent the editor table-row-plus operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const TableRowPlusIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.structure.table-row-plus", description: "Editor table-row-plus control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.structure.table-row-plus", origin: "@xsaas/ui/editor/icons/structure/table-row-plus-icon.tsx", component: TableRowPlusIconSource,
 } } },
});

/** @aiPurpose Represent the editor table-column-plus operation with the canonical glyph.
 * @aiUsage Preserve the containing control name; pass explicit theme for another supported binding. */
export const TableColumnPlusIcon = /* @__PURE__ */ semanticVector({
 name: "icon.editor.structure.table-column-plus", description: "Editor table-column-plus control",
 kind: 'vector', fallbackStyle: 'default', variants: { default: { common: {
 kind: 'vector', id: "editor.structure.table-column-plus", origin: "@xsaas/ui/editor/icons/structure/table-column-plus-icon.tsx", component: TableColumnPlusIconSource,
 } } },
});
