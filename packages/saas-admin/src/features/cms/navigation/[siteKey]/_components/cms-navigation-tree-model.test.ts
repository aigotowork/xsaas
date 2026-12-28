/** @aiPurpose Verify navigation movement, path and selection invariants independently of its UI library. */
import { describe, expect, test } from "vitest";

import { CMS_NAVIGATION_NODE_TYPES } from "@xsaas/saas-server/modules/cms/model/index.ts";

import { buildEditableTree, computeResolvedPaths, findTreeNodeById, getMoveTargetIds, getNavigationEditorView, getNavigationAncestorIds, moveNode, moveNodeAmongSiblings, moveNodeToRoot, removeNode, serializeEditableTree, toSavedNavigationItems, withNodeIcon, type CmsNavigationEditorNode } from "./cms-navigation-tree-model";

const UPLOADED_SVG = '<svg viewBox="0 0 24 24"><path fill="#1DA1F2" d="M0 0h24v24H0z"/></svg>';

function editorNode(overrides: Partial<CmsNavigationEditorNode> = {}): CmsNavigationEditorNode {
  return {
    id: "cms_nav_1",
    parentId: null,
    nodeType: CMS_NAVIGATION_NODE_TYPES.GROUP,
    title: "Guides",
    iconBody: null,
    entryId: null,
    slugSegment: "guides",
    sortOrder: 0,
    ...overrides,
  };
}

describe("withNodeIcon moves all three icon fields together", () => {
  test("a pick writes the key, the preview body, and the upload", () => {
    const picked = withNodeIcon(editorNode(), {
      key: "custom:logo-1a2b3c",
      icon: { markup: UPLOADED_SVG },
      svg: UPLOADED_SVG,
    });

    expect(picked.icon).toBe("custom:logo-1a2b3c");
    expect(picked.iconBody).toEqual({ markup: UPLOADED_SVG });
    expect(picked.iconSvg).toBe(UPLOADED_SVG);
  });

  test("a catalog pick clears the upload the previous pick left behind", () => {
    const uploaded = withNodeIcon(editorNode(), {
      key: "custom:logo-1a2b3c",
      icon: { markup: UPLOADED_SVG },
      svg: UPLOADED_SVG,
    });
    const picked = withNodeIcon(uploaded, {
      key: "lucide:house",
      icon: { markup: '<svg stroke="currentColor"><path d="M3 9l9-7 9 7"/></svg>' },
    });

    expect(picked.icon).toBe("lucide:house");
    expect(picked.iconSvg).toBeNull();
  });

  test("a remove leaves no body and no upload for a preview to draw", () => {
    const cleared = withNodeIcon(
      editorNode({
        icon: "custom:logo-1a2b3c",
        iconBody: { markup: UPLOADED_SVG },
        iconSvg: UPLOADED_SVG,
      }),
      null
    );

    expect(cleared.icon).toBeNull();
    expect(cleared.iconBody).toBeNull();
    expect(cleared.iconSvg).toBeNull();
  });

  test("keeps every field the icon rule does not own", () => {
    const cleared = withNodeIcon(
      editorNode({ title: "Guides", iconColor: "#ef4444", sortOrder: 3 }),
      null
    );

    expect(cleared.title).toBe("Guides");
    expect(cleared.iconColor).toBe("#ef4444");
    expect(cleared.sortOrder).toBe(3);
  });
});

describe("toSavedNavigationItems", () => {
  test("drops the preview body and keeps the upload the server still needs", () => {
    const [saved] = toSavedNavigationItems([
      editorNode({
        icon: "custom:logo-1a2b3c",
        iconBody: { markup: UPLOADED_SVG },
        iconSvg: UPLOADED_SVG,
      }),
    ]);

    expect(saved).not.toHaveProperty("iconBody");
    expect(saved.iconSvg).toBe(UPLOADED_SVG);
  });
});

function navigationFixture(): CmsNavigationEditorNode[] {
  return [
    editorNode({ id: "first", title: "First", slugSegment: "first", sortOrder: 0 }),
    editorNode({ id: "child", parentId: "first", title: "Child", slugSegment: "child", sortOrder: 0 }),
    editorNode({ id: "leaf", parentId: "child", title: "Leaf", slugSegment: "leaf", sortOrder: 0 }),
    editorNode({ id: "second", title: "Second", slugSegment: "second", sortOrder: 1 }),
    editorNode({ id: "third", title: "Third", slugSegment: "third", sortOrder: 2 }),
  ];
}

describe("navigation moves preserve subtrees and ordering", () => {
  test("nesting moves the entire subtree and normalizes sibling positions", () => {
    const moved = moveNode({ items: navigationFixture(), draggedId: "first", targetId: "second", position: "inside" });
    expect(moved.find((node) => node.id === "first")?.parentId).toBe("second");
    expect(moved.find((node) => node.id === "child")?.parentId).toBe("first");
    expect(moved.find((node) => node.id === "leaf")?.parentId).toBe("child");
    expect(buildEditableTree(moved).map((node) => [node.id, node.sortOrder])).toEqual([["second", 0], ["third", 1]]);
  });

  test.each(["before", "after"] as const)("sibling placement %s keeps the descendant chain", (position) => {
    const moved = moveNode({ items: navigationFixture(), draggedId: "first", targetId: "third", position });
    expect(buildEditableTree(moved).map((node) => node.id)).toEqual(position === "before" ? ["second", "first", "third"] : ["second", "third", "first"]);
    expect(getNavigationAncestorIds({ items: moved, nodeId: "leaf" })).toEqual(["first", "child"]);
  });

  test.each(["first", "child", "leaf", "missing"])("rejects a self, descendant or absent target %s without losing nodes", (targetId) => {
    const items = navigationFixture();
    expect(moveNode({ items, draggedId: "first", targetId, position: "inside" })).toBe(items);
  });

  test("parent choices and drop guards share the same allowed targets", () => {
    const items = navigationFixture();
    expect([...getMoveTargetIds({ items, nodeId: "first" })]).toEqual(["second", "third"]);
    expect([...getMoveTargetIds({ items, nodeId: "missing" })]).toEqual([]);
  });

  test("touch and keyboard moves retain the parent and stop at sibling boundaries", () => {
    const items = navigationFixture();
    expect(moveNodeAmongSiblings({ items, nodeId: "first", direction: "up" })).toBe(items);
    expect(moveNodeAmongSiblings({ items, nodeId: "third", direction: "down" })).toBe(items);
    const moved = moveNodeAmongSiblings({ items, nodeId: "first", direction: "down" });
    expect(buildEditableTree(moved).map((node) => node.id)).toEqual(["second", "first", "third"]);
    expect(moved.find((node) => node.id === "child")?.parentId).toBe("first");
    const restored = moveNodeAmongSiblings({ items: moved, nodeId: "first", direction: "up" });
    expect(buildEditableTree(restored).map((node) => node.id)).toEqual(["first", "second", "third"]);
  });

  test.each(["start", "end"] as const)("moving a nested subtree to root %s preserves its descendants", (position) => {
    const moved = moveNodeToRoot({ items: navigationFixture(), draggedId: "child", position });
    const roots = buildEditableTree(moved);
    expect(roots[position === "start" ? 0 : roots.length - 1].id).toBe("child");
    expect(moved.find((node) => node.id === "child")?.parentId).toBeNull();
    expect(getNavigationAncestorIds({ items: moved, nodeId: "leaf" })).toEqual(["child"]);
    expect(roots.map((node) => node.sortOrder)).toEqual([0, 1, 2, 3]);
  });

  test("canonical paths follow the new parent before and after save serialization", () => {
    const items = moveNode({ items: navigationFixture(), draggedId: "child", targetId: "second", position: "inside" });
    const paths = computeResolvedPaths({ items, basePath: "/knowledge" });
    expect(paths.get("leaf")).toBe("/knowledge/second/child/leaf");
    const saved = toSavedNavigationItems(items);
    expect(saved.find((node) => node.id === "child")?.parentId).toBe("second");
    expect(saved).toHaveLength(navigationFixture().length);
  });

  test("subtree deletion removes only the selected node and all of its descendants", () => {
    const next = serializeEditableTree(removeNode(buildEditableTree(navigationFixture()), "child").nextNodes);
    expect(next.map((node) => node.id)).toEqual(["first", "second", "third"]);
    expect(findTreeNodeById(buildEditableTree(next), "leaf")).toBeNull();
  });
});

describe("navigation selection reveal", () => {
  test("derives the selected panel view from the same draft tree", () => {
    const view = getNavigationEditorView({
      items: navigationFixture(),
      selectedId: "leaf",
      basePath: "/knowledge",
    });

    expect(view.selectedNodeId).toBe("leaf");
    expect(view.selectedNode?.parentId).toBe("child");
    expect(view.panelResolvedPath).toBe("/knowledge/first/child/leaf");
    expect(view.parentOptions.some((option) => option.value === "leaf")).toBe(false);
    expect(view.parentOptions.some((option) => option.value === "child")).toBe(true);

    const rootView = getNavigationEditorView({ items: navigationFixture(), selectedId: "first", basePath: "/knowledge" });
    expect(rootView.selectedDescendantCount).toBe(2);
    expect(rootView.parentOptions.map((option) => option.value)).toEqual(["second", "third"]);

    const linkedItems = navigationFixture().map((node) => node.id === "leaf" ? { ...node, entryId: "linked-entry" } : node);
    const fromEntry = getNavigationEditorView({ items: linkedItems, selectedId: "stale", initialEntryId: "linked-entry", basePath: "/knowledge" });
    expect(fromEntry.selectedNodeId).toBe("leaf");
    const fromNode = getNavigationEditorView({ items: linkedItems, selectedId: "second", initialEntryId: "linked-entry", basePath: "/knowledge" });
    expect(fromNode.selectedNodeId).toBe("second");
  });

  test("reveals every ancestor in root-to-parent order for a deep entry", () => {
    expect(getNavigationAncestorIds({ items: navigationFixture(), nodeId: "leaf" })).toEqual(["first", "child"]);
  });

  test("recomputes the reveal chain after reparenting or moving to root", () => {
    const moved = moveNode({ items: navigationFixture(), draggedId: "child", targetId: "second", position: "inside" });
    expect(getNavigationAncestorIds({ items: moved, nodeId: "leaf" })).toEqual(["second", "child"]);
    const roots = moveNodeToRoot({ items: moved, draggedId: "leaf", position: "end" });
    expect(getNavigationAncestorIds({ items: roots, nodeId: "leaf" })).toEqual([]);
  });

  test("includes unsaved temporary parents and tolerates an absent target", () => {
    const items = [...navigationFixture(), editorNode({ id: "temp_parent", sortOrder: 3 }), editorNode({ id: "temp_child", parentId: "temp_parent", sortOrder: 0 })];
    expect(getNavigationAncestorIds({ items, nodeId: "temp_child" })).toEqual(["temp_parent"]);
    expect(getNavigationAncestorIds({ items, nodeId: "missing" })).toEqual([]);
  });
});
