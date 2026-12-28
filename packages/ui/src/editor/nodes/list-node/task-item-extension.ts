import { mergeAttributes } from "@tiptap/core";
import { TaskItem as TiptapTaskItem } from "@tiptap/extension-list";

/** @aiusage Register TaskItem in the shared editor/static schema; its serialized checkbox name follows the task content or configured a11y callback. */
export const TaskItem = TiptapTaskItem.extend({
  renderHTML({ node, HTMLAttributes }) {
    // Upstream names checkboxes only in its editor node view, leaving static output unnamed.
    // Empty tasks use the schema identifier unless the host supplies a localized callback.
    const label = this.options.a11y?.checkboxLabel?.(node, node.attrs.checked) || node.firstChild?.textContent.trim() || this.name;
    return [
      "li",
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, { "data-type": this.name }),
      ["label", ["input", { type: "checkbox", checked: node.attrs.checked ? "checked" : null, "aria-label": label }], ["span"]],
      ["div", 0],
    ];
  },
});
