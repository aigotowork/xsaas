/** @aiPurpose Convert CMS editor JSON into stable Markdown text for version comparison. */
import type { JSONContent } from "@tiptap/core";

import { ALERT_BLOCK_NODE_NAME } from "@xsaas/ui/editor/nodes/alert-block/alert-block-types.ts";

/** @aiPurpose Project persisted editor content into normalized Markdown for diffing.
 * @aiUsage Pass the current or selected CMS version content before line comparison. */
export function contentToMarkdown(content: JSONContent): string {
  return normalizeMarkdown(renderMarkdownNode({ node: content }));
}

function renderMarkdownNode({
  node,
  parentType,
}: {
  node: JSONContent;
  parentType?: string;
}): string {
  if (typeof node.text === "string") {
    return renderMarkedText({ marks: node.marks, text: node.text });
  }

  switch (node.type) {
    case "doc":
      return renderBlockChildren({ node });
    case "paragraph":
      return renderInlineChildren({ node });
    case "heading":
      return `${"#".repeat(getHeadingLevel(node))} ${renderInlineChildren({ node })}`;
    case "blockquote":
      return prefixLines({ prefix: "> ", value: renderBlockChildren({ node }) });
    case "codeBlock":
      return renderCodeBlock({ node });
    case "bulletList":
    case "orderedList":
    case "taskList":
      return renderList({ node });
    case "listItem":
    case "taskItem":
      return renderListItem({ node });
    case "horizontalRule":
      return "---";
    case "hardBreak":
      return "  \n";
    case "image":
      return renderImage(node);
    case "table":
      return renderTable(node);
    case ALERT_BLOCK_NODE_NAME:
      return renderAlertBlock(node);
    default:
      return parentType === "paragraph"
        ? renderInlineChildren({ node })
        : renderBlockChildren({ node });
  }
}

function renderBlockChildren({
  node,
}: {
  node: JSONContent;
}): string {
  return renderNonEmptyChildren({ node, separator: "\n\n" });
}

function renderNonEmptyChildren({
  node,
  separator,
}: {
  node: JSONContent;
  separator: string;
}): string {
  return (node.content ?? [])
    .map((child) => renderMarkdownNode({ node: child, parentType: node.type }))
    .filter((value) => value.trim().length > 0)
    .join(separator);
}

function renderInlineChildren({ node }: { node: JSONContent }): string {
  return (node.content ?? [])
    .map((child) => renderMarkdownNode({ node: child, parentType: node.type }))
    .join("");
}

function renderMarkedText({
  marks,
  text,
}: {
  marks: JSONContent["marks"];
  text: string;
}): string {
  return (marks ?? []).reduce((value, mark) => {
    switch (mark.type) {
      case "bold":
        return `**${value}**`;
      case "italic":
        return `*${value}*`;
      case "strike":
        return `~~${value}~~`;
      case "code":
        return `\`${value.replace(/`/g, "\\`")}\``;
      case "link":
        return typeof mark.attrs?.href === "string" ? `[${value}](${mark.attrs.href})` : value;
      case "highlight":
        return `==${value}==`;
      default:
        return value;
    }
  }, text);
}

function renderCodeBlock({ node }: { node: JSONContent }): string {
  const language = typeof node.attrs?.language === "string" ? node.attrs.language : "";

  return `\`\`\`${language}\n${renderInlineChildren({ node })}\n\`\`\``;
}

function renderList({ node }: { node: JSONContent }): string {
  const start = typeof node.attrs?.start === "number" ? node.attrs.start : 1;

  return (node.content ?? [])
    .map((item, index) => {
      const marker = getListMarker({ item, list: node, number: start + index });
      const lines = renderListItem({ node: item }).split("\n");

      return lines
        .map((line, lineIndex) => (lineIndex === 0 ? `${marker} ${line}` : `  ${line}`))
        .join("\n");
    })
    .join("\n");
}

function getListMarker({
  item,
  list,
  number,
}: {
  item: JSONContent;
  list: JSONContent;
  number: number;
}): string {
  if (list.type === "orderedList") {
    return `${number}.`;
  }

  if (list.type === "taskList" || item.type === "taskItem") {
    return item.attrs?.checked ? "- [x]" : "- [ ]";
  }

  return "-";
}

function renderListItem({ node }: { node: JSONContent }): string {
  return renderNonEmptyChildren({ node, separator: "\n" });
}

function renderImage(node: JSONContent): string {
  const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt : "";
  const src = typeof node.attrs?.src === "string" ? node.attrs.src : "";
  const title = typeof node.attrs?.title === "string" ? ` "${node.attrs.title}"` : "";

  return `![${alt}](${src}${title})`;
}

function renderTable(node: JSONContent): string {
  const rows = (node.content ?? [])
    .map((row) => (row.content ?? [])
      .map((cell) => escapeMarkdownTableCell(renderInlineChildren({ node: cell }).trim()))
    )
    .filter((row) => row.length > 0);

  if (rows.length === 0) {
    return "";
  }

  const [header = [], ...body] = rows;
  const separator = header.map(() => "---");

  return [header, separator, ...body]
    .map((row) => `| ${row.join(" | ")} |`)
    .join("\n");
}

function renderAlertBlock(node: JSONContent): string {
  const title = typeof node.attrs?.title === "string" ? node.attrs.title.trim() : "";
  const body = typeof node.attrs?.body === "string" ? node.attrs.body.trim() : "";
  const variant = typeof node.attrs?.variant === "string" ? node.attrs.variant.toUpperCase() : "INFO";
  const lines = [`[!${variant}]`];

  if (title) {
    lines.push(`**${title}**`);
  }

  if (body) {
    lines.push("", ...body.split("\n"));
  }

  return prefixLines({ prefix: "> ", value: lines.join("\n") });
}

function getHeadingLevel(node: JSONContent): number {
  return typeof node.attrs?.level === "number"
    ? Math.min(Math.max(node.attrs.level, 1), 6)
    : 2;
}

function prefixLines({
  prefix,
  value,
}: {
  prefix: string;
  value: string;
}): string {
  return value
    .split("\n")
    .map((line) => `${prefix}${line}`.trimEnd())
    .join("\n");
}

function escapeMarkdownTableCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\n/g, "<br>");
}

function normalizeMarkdown(value: string): string {
  return value
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
