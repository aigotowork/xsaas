import "server-only";

import type { JSONContent } from "@tiptap/core";

import type { TableOfContentsItem } from "@xsaas/saas-server/modules/cms/rendering/table-of-contents-tree.ts";
import { nextHeadingId } from "@xsaas/saas-server/modules/content/mdx/headings.ts";

export { nextHeadingId } from "@xsaas/saas-server/modules/content/mdx/headings.ts";

export function getNodeText(node: JSONContent | undefined): string {
  if (!node) {
    return "";
  }

  if (typeof node.text === "string") {
    return node.text;
  }

  return (node.content ?? []).map((child) => getNodeText(child)).join("");
}

export function extractTableOfContents(content: JSONContent): TableOfContentsItem[] {
  const usedIds = new Map<string, number>();
  const headings: TableOfContentsItem[] = [];

  const visit = (node: JSONContent | undefined) => {
    if (!node) {
      return;
    }

    if (node.type === "heading") {
      const text = getNodeText(node).trim();
      const level = typeof node.attrs?.level === "number" ? node.attrs.level : 2;

      if (text) {
        headings.push({
          id: nextHeadingId({ usedIds, text }),
          level,
          text,
        });
      }
    }

    (node.content ?? []).forEach((child) => visit(child));
  };

  visit(content);

  return headings;
}
