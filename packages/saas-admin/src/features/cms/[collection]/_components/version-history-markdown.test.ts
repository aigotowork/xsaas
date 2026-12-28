/** @aiPurpose Pin the rendered Markdown used to compare persisted CMS versions. */
import { describe, expect, it } from "vitest";
import type { JSONContent } from "@tiptap/core";

import { ALERT_BLOCK_NODE_NAME } from "@xsaas/ui/editor/nodes/alert-block/alert-block-types.ts";
import { contentToMarkdown } from "./version-history-markdown";

describe("contentToMarkdown", () => {
  it("preserves editor structure and marks in version comparison text", () => {
    const content: JSONContent = {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Revision" }] },
        { type: "paragraph", content: [
          { type: "text", text: "Bold", marks: [{ type: "bold" }] },
          { type: "text", text: " linked", marks: [{ type: "link", attrs: { href: "/docs" } }] },
        ] },
        { type: "orderedList", attrs: { start: 3 }, content: [
          { type: "listItem", content: [
            { type: "paragraph", content: [{ type: "text", text: "First" }] },
            { type: "paragraph", content: [{ type: "text", text: "Continued" }] },
            { type: "bulletList", content: [
              { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Nested" }] }] },
            ] },
          ] },
        ] },
        { type: "table", content: [
          { type: "tableRow", content: [
            { type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "Name" }] }] },
          ] },
          { type: "tableRow", content: [
            { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "A|B" }] }] },
          ] },
        ] },
        { type: ALERT_BLOCK_NODE_NAME, attrs: { title: "Note", variant: "warning", body: "Check this" } },
      ],
    };

    expect(contentToMarkdown(content)).toBe([
      "## Revision",
      "**Bold**[ linked](/docs)",
      "3. First\n  Continued\n  - Nested",
      "| Name |\n| --- |\n| A\\|B |",
      "> [!WARNING]\n> **Note**\n>\n> Check this",
    ].join("\n\n"));
  });

  it("returns an empty string for empty editor content", () => {
    expect(contentToMarkdown({ type: "doc", content: [] })).toBe("");
  });

  it("retains text from unknown nodes and leaves links without an href as plain text", () => {
    const content: JSONContent = {
      type: "doc",
      content: [
        { type: "futureBlock", content: [{ type: "paragraph", content: [{ type: "text", text: "Block text" }] }] },
        { type: "paragraph", content: [
          { type: "futureInline", content: [{ type: "text", text: "inline text" }] },
          { type: "text", text: " and plain", marks: [{ type: "link", attrs: { href: null } }] },
        ] },
      ],
    };

    expect(contentToMarkdown(content)).toBe("Block text\n\ninline text and plain");
  });
});
