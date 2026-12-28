import type { JSONContent } from "@tiptap/core";
import { renderToHTMLString } from "@tiptap/static-renderer/pm/html-string";
import { describe, expect, test } from "vitest";

import { getTiptapBaseExtensions } from "@xsaas/ui/editor/tiptap-base-extensions.ts";
import { TaskItem } from "./task-item-extension";

describe("shared task-item serialization", () => {
  test.each([false, true])("names the static checkbox from task text and preserves checked=%s", (checked) => {
    const content = taskDocument({ checked, text: '<Review "draft" & publish>' });
    const html = renderToHTMLString({ content, extensions: getTiptapBaseExtensions() });

    expect(html).toContain('aria-label="&lt;Review &quot;draft&quot; &amp; publish&gt;"');
    expect(html).toContain(`data-checked="${String(checked)}"`);
    expect(html.includes('checked="checked"')).toBe(checked);
    expect(html).toContain("<div><p>&lt;Review");
  });

  test("keeps an accessible name for empty tasks", () => {
    const html = renderToHTMLString({ content: taskDocument({ checked: false, text: "" }), extensions: getTiptapBaseExtensions() });
    expect(html).toContain(`aria-label="${TaskItem.name}"`);
  });

  test("honors the host accessibility callback for static output", () => {
    const extensions = getTiptapBaseExtensions().map((extension) => extension.name === TaskItem.name
      ? TaskItem.configure({ ...extension.options, a11y: { checkboxLabel: (node, checked) => `${checked ? "完成" : "待办"}：${node.textContent}` } })
      : extension);
    const html = renderToHTMLString({ content: taskDocument({ checked: true, text: "审核" }), extensions });
    expect(html).toContain('aria-label="完成：审核"');
  });

  test("retains nested task content and its independent names", () => {
    const content = taskDocument({ checked: false, text: "Parent" });
    content.content![0].content![0].content!.push({ type: "taskList", content: [{ type: "taskItem", attrs: { checked: true }, content: [{ type: "paragraph", content: [{ type: "text", text: "Child" }] }] }] });
    const html = renderToHTMLString({ content, extensions: getTiptapBaseExtensions() });
    expect(html).toContain('aria-label="Parent"');
    expect(html).toContain('aria-label="Child"');
    expect(html.match(/type="checkbox"/g)).toHaveLength(2);
  });
});

function taskDocument({ checked, text }: { checked: boolean; text: string }): JSONContent {
  return { type: "doc", content: [{ type: "taskList", content: [{ type: "taskItem", attrs: { checked }, content: [{ type: "paragraph", ...(text ? { content: [{ type: "text", text }] } : {}) }] }] }] };
}
