import { describe, expect, test } from "vitest";

import { CMS_NAVIGATION_NODE_TYPES } from "@xsaas/saas-server/modules/cms/model/index.ts";

import { selectNavigationRootPath } from "./cms-navigation-tree";
import { hydrateCmsNavigationPaths } from "./cms-paths";

interface TestNode {
  nodeType: string;
  resolvedPath: string | null;
  live: boolean;
  children: TestNode[];
}

function page(resolvedPath: string, live = true): TestNode {
  return { nodeType: CMS_NAVIGATION_NODE_TYPES.PAGE, resolvedPath, live, children: [] };
}

function group(resolvedPath: string | null, children: TestNode[]): TestNode {
  return { nodeType: CMS_NAVIGATION_NODE_TYPES.GROUP, resolvedPath, live: false, children };
}

function rootPath(nodes: TestNode[]): string | null {
  return selectNavigationRootPath({ nodes, isLivePage: (node) => node.live });
}

describe("selectNavigationRootPath", () => {
  test("takes the first live page, depth first", () => {
    expect(rootPath([
      group("/docs/start", [page("/docs/start/intro"), page("/docs/start/next")]),
      page("/docs/cli"),
    ])).toBe("/docs/start/intro");
  });

  // An unpublished first page hands the link to the next live page.
  test("skips a page that is not live, and keeps its live children in place", () => {
    expect(rootPath([
      { ...page("/docs/draft", false), children: [page("/docs/draft/child")] },
      page("/docs/cli"),
    ])).toBe("/docs/draft/child");
    expect(rootPath([group(null, [page("/docs/a", false)]), page("/docs/cli")])).toBe("/docs/cli");
  });

  test("never takes a group, even one with a path", () => {
    expect(rootPath([group("/docs/start", [])])).toBeNull();
  });

  test("a tree with no live page has no root path", () => {
    expect(rootPath([])).toBeNull();
    expect(rootPath([page("/docs/a", false)])).toBeNull();
  });
});

describe("hydrateCmsNavigationPaths", () => {
  test("hydrates unordered nested groups and pages without changing explicit paths, order or input", () => {
    const items = [
      { id: "page", parentId: "nested", slugSegment: "Introduction", resolvedPath: null },
      { id: "explicit", parentId: "root", slugSegment: "Legacy", resolvedPath: "/keep/Case" },
      { id: "child", parentId: "explicit", slugSegment: "Child", resolvedPath: null },
      { id: "nested", parentId: "label", slugSegment: "Install & Configure", resolvedPath: null },
      { id: "label", parentId: "root", slugSegment: null, resolvedPath: null },
      { id: "root", parentId: null, slugSegment: "Getting Started", resolvedPath: null },
      { id: "orphan", parentId: "absent", slugSegment: "Reference", resolvedPath: null },
    ];
    const hydrated = hydrateCmsNavigationPaths({ items, basePath: "/manual" });
    expect(hydrated.map((node) => [node.id, node.resolvedPath])).toEqual([
      ["page", "/manual/getting-started/install-and-configure/introduction"],
      ["explicit", "/keep/Case"],
      ["child", "/manual/getting-started/legacy/child"],
      ["nested", "/manual/getting-started/install-and-configure"],
      ["label", null],
      ["root", "/manual/getting-started"],
      ["orphan", "/manual/reference"],
    ]);
    expect(items[0].resolvedPath).toBeNull();
    expect(hydrateCmsNavigationPaths({ items: hydrated, basePath: "/manual" })).toEqual(hydrated);
  });
});
