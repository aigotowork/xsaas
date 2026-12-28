import { describe, expect, test } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import type { ContentSummary } from "../contracts";
import type { DocsNavigationNode } from "./contracts";
import { fileDocsNavigation, selectDocsPosition } from "./navigation";

function summary(): ContentSummary {
  return {
    facts: {
      candidate: { source: { kind: "mdx", sourceId: "docs-files", recordId: "guide" }, contentLocale: DEFAULT_LOCALE },
      collection: "docs", translationGroupId: "guide", kind: "docs-article", access: "public",
      publication: { state: "published" }, title: "Guide", contentPresence: "present", seo: {},
      route: { state: "served", key: { pathname: "/docs/guide", locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "real" },
    }, discovery: { markdown: "complete", search: "body", llms: "include" },
  };
}

function node(input: Partial<DocsNavigationNode>): DocsNavigationNode {
  return { id: "node", title: "Node", resolvedPath: null, nodeType: "page", children: [], ...input };
}

describe("Docs navigation", () => {
  test("projects real published file pages without fabricating CMS entry records", () => {
    const item = summary();
    const draft = { ...item, facts: { ...item.facts, publication: { state: "draft" as const } } };
    const privateItem = { ...item, facts: { ...item.facts, access: "preview" as const } };
    const nodes = fileDocsNavigation([item, draft, privateItem]);
    expect(nodes).toHaveLength(1);
    expect(nodes[0]).toMatchObject({ title: item.facts.title, resolvedPath: "/docs/guide" });
    expect(nodes[0]).not.toHaveProperty("entry");
  });

  test("uses depth-first reading order, skips groups and deduplicates links", () => {
    const first = node({ id: "first", resolvedPath: "/docs/first" });
    const second = node({ id: "second", resolvedPath: "/docs/second" });
    const group = node({ id: "section", nodeType: "group", resolvedPath: "/docs/section", children: [first, second] });
    const code = node({ id: "code", resolvedPath: "/docs/api" });
    const position = selectDocsPosition({ nodes: [group, first, code], pathname: second.resolvedPath! });
    expect(position.breadcrumbs).toEqual([group]);
    expect(position.previous).toEqual(first);
    expect(position.next).toEqual(code);
    expect(selectDocsPosition({ nodes: [group], pathname: "/docs/missing" })).toEqual({ breadcrumbs: [], previous: undefined, next: undefined });
  });
});
