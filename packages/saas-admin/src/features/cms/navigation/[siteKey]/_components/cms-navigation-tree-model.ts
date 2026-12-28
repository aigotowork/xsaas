/** @aiPurpose Preserve the navigation editor's tree, movement, path and icon invariants independently of presentation. */
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { type CmsNavigationFlatNode, type CmsNavigationSaveNode, type CmsNavigationTreeNode } from "@xsaas/saas-server/modules/cms/navigation/index.ts";
// Type-only, so it is erased and the picker chunk still loads on the first open.
import type { CmsIconSelection } from "./cms-icon-picker-dialog";
import { CMS_NAVIGATION_NODE_TYPES, type CmsIconBody, type CmsIconBodyByKey } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { assembleNavigationTree } from "@xsaas/saas-server/modules/cms/navigation/cms-navigation-tree.ts";
import { buildCmsResolvedPath } from "@xsaas/saas-server/modules/cms/navigation/cms-paths.ts";
import { generateSlug } from "@xsaas/saas-server/runtime/utils/slugify.ts";

export type DropPosition = "before" | "inside" | "after";

/**
 * A flat node plus the two icon fields the editor needs and the table does not hold: the markup
 * that previews the icon, and the uploaded document behind a `custom:` key. `toSavedNavigationItems`
 * drops the preview; only `iconSvg` travels on, and only until the save stores a body for the key.
 *
 * The three icon fields move as one — see `withNodeIcon`.
 */
export interface CmsNavigationEditorNode extends CmsNavigationFlatNode {
  iconBody: CmsIconBody | null;
  iconSvg?: string | null;
}

/**
 * Sets or clears all three icon fields together. A key with no body draws nothing, and a body or an
 * upload left behind by a cleared key keeps every preview drawing an icon the save will not store,
 * so pick and remove both go through here rather than writing the fields they each care about.
 */
export function withNodeIcon(
  node: CmsNavigationEditorNode,
  selection: CmsIconSelection | null
): CmsNavigationEditorNode {
  return {
    ...node,
    icon: selection?.key ?? null,
    iconBody: selection?.icon ?? null,
    iconSvg: selection?.svg ?? null,
  };
}

interface EditableTreeNode extends CmsNavigationEditorNode {
  children: EditableTreeNode[];
}

// The locales a node resolves a translated title in: a PAGE node borrows its
// linked entry's translations; any node's explicit `titleTranslations` override
// counts too. Drives the at-a-glance row coverage flags.
export function getRowTranslatedLocales({
  node,
  entryLocalesByEntryId,
}: {
  node: CmsNavigationEditorNode;
  entryLocalesByEntryId: Record<string, string[]>;
}): Set<Locale> {
  const translated = new Set<Locale>([DEFAULT_LOCALE]);

  if (node.entryId) {
    for (const locale of entryLocalesByEntryId[node.entryId] ?? []) {
      if (ENABLED_LOCALES.includes(locale as Locale)) {
        translated.add(locale as Locale);
      }
    }
  }

  if (node.titleTranslations) {
    for (const [locale, value] of Object.entries(node.titleTranslations)) {
      if (value?.trim() && ENABLED_LOCALES.includes(locale as Locale)) {
        translated.add(locale as Locale);
      }
    }
  }

  return translated;
}

export function flattenNavigationTree({
  nodes,
  iconBodyByKey,
}: {
  nodes: CmsNavigationTreeNode[];
  iconBodyByKey: CmsIconBodyByKey;
}): CmsNavigationEditorNode[] {
  return nodes.flatMap((node) => [
    {
      id: node.id,
      parentId: node.parentId,
      nodeType: node.nodeType,
      title: node.title,
      titleTranslations: node.titleTranslations ?? null,
      icon: node.icon ?? null,
      iconBody: (node.icon ? iconBodyByKey[node.icon] : null) ?? null,
      // A loaded node's markup is already stored, so it never re-sends the uploaded document.
      iconSvg: null,
      iconColor: node.iconColor ?? null,
      entryId: node.entryId ?? null,
      slugSegment: node.slugSegment ?? null,
      sortOrder: node.sortOrder,
    },
    ...flattenNavigationTree({ nodes: node.children, iconBodyByKey }),
  ]);
}

// The save payload: the same nodes without the preview markup, which the server never reads and
// would otherwise send a full tree's worth of SVG back over the wire.
export function toSavedNavigationItems(
  items: CmsNavigationEditorNode[]
): CmsNavigationSaveNode[] {
  return items.map(({ iconBody: __iconBody, ...item }) => item);
}

export function buildEditableTree(items: CmsNavigationEditorNode[]): EditableTreeNode[] {
  const nodeMap = new Map<string, EditableTreeNode>(
    items.map((item) => [item.id, { ...item, children: [] }])
  );
  return assembleNavigationTree(nodeMap);
}

export function serializeEditableTree(
  nodes: EditableTreeNode[],
  parentId: string | null = null
): CmsNavigationEditorNode[] {
  return nodes.flatMap((node, index) => {
    const currentNode: CmsNavigationEditorNode = {
      id: node.id,
      parentId,
      nodeType: node.nodeType,
      title: node.title,
      titleTranslations: node.titleTranslations ?? null,
      icon: node.icon ?? null,
      iconBody: node.iconBody ?? null,
      iconSvg: node.iconSvg ?? null,
      iconColor: node.iconColor ?? null,
      entryId: node.entryId,
      slugSegment: node.slugSegment,
      sortOrder: index,
    };

    return [currentNode, ...serializeEditableTree(node.children, node.id)];
  });
}

export function removeNode(
  nodes: EditableTreeNode[],
  nodeId: string
): {
  nextNodes: EditableTreeNode[];
  removedNode: EditableTreeNode | null;
} {
  let removedNode: EditableTreeNode | null = null;

  const nextNodes = nodes
    .filter((node) => {
      if (node.id === nodeId) {
        removedNode = node;
        return false;
      }

      return true;
    })
    .map((node) => {
      if (removedNode) {
        return node;
      }

      const childResult = removeNode(node.children, nodeId);
      if (childResult.removedNode) {
        removedNode = childResult.removedNode;
        return {
          ...node,
          children: childResult.nextNodes,
        };
      }

      return node;
    });

  return { nextNodes, removedNode };
}

function insertNode(
  nodes: EditableTreeNode[],
  targetId: string,
  position: DropPosition,
  nodeToInsert: EditableTreeNode
): EditableTreeNode[] {
  const targetIndex = nodes.findIndex((node) => node.id === targetId);

  if (targetIndex >= 0) {
    if (position === "inside") {
      return nodes.map((node) =>
        node.id === targetId
          ? {
              ...node,
              children: [...node.children, nodeToInsert],
            }
          : node
      );
    }

    const insertIndex = position === "before" ? targetIndex : targetIndex + 1;
    return [
      ...nodes.slice(0, insertIndex),
      nodeToInsert,
      ...nodes.slice(insertIndex),
    ];
  }

  return nodes.map((node) => ({
    ...node,
    children: insertNode(node.children, targetId, position, nodeToInsert),
  }));
}

function getDescendantIds(node: EditableTreeNode): Set<string> {
  return node.children.reduce((acc, child) => {
    acc.add(child.id);
    getDescendantIds(child).forEach((id) => acc.add(id));
    return acc;
  }, new Set<string>([node.id]));
}

export function findTreeNodeById(
  nodes: EditableTreeNode[],
  nodeId: string
): EditableTreeNode | null {
  for (const node of nodes) {
    if (node.id === nodeId) {
      return node;
    }

    const matchingChild = findTreeNodeById(node.children, nodeId);
    if (matchingChild) {
      return matchingChild;
    }
  }

  return null;
}

export function moveNode({
  items,
  draggedId,
  targetId,
  position,
}: {
  items: CmsNavigationEditorNode[];
  draggedId: string;
  targetId: string;
  position: DropPosition;
}): CmsNavigationEditorNode[] {
  if (!getMoveTargetIds({ items, nodeId: draggedId }).has(targetId)) {
    return items;
  }
  const tree = buildEditableTree(items);
  const removedResult = removeNode(tree, draggedId);

  if (!removedResult.removedNode) {
    return items;
  }

  const nextTree = insertNode(
    removedResult.nextNodes,
    targetId,
    position,
    removedResult.removedNode
  );

  return serializeEditableTree(nextTree);
}

/** @aiPurpose Exclude self, descendants and absent targets from every navigation move surface. @aiUsage Use for tree drop guards and parent choices; moveNode enforces the same selector. */
export function getMoveTargetIds({ items, nodeId }: { items: CmsNavigationEditorNode[]; nodeId: string }): Set<string> {
  const node = findTreeNodeById(buildEditableTree(items), nodeId);
  if (!node) {
    return new Set();
  }
  const descendants = getDescendantIds(node);
  return new Set(items.filter((item) => !descendants.has(item.id)).map((item) => item.id));
}

/** @aiPurpose Derive every selected-node view used by the editor from one draft snapshot. @aiUsage Keep selection, parent choices, sibling controls and canonical preview paths on the same tree model. */
export function getNavigationEditorView({
  items,
  selectedId,
  initialEntryId,
  basePath,
}: {
  items: CmsNavigationEditorNode[];
  selectedId: string | null;
  initialEntryId?: string;
  basePath: string;
}) {
  const tree = buildEditableTree(items);
  const rows = getFlattenedVisibleRows(tree);
  const resolvedPaths = computeResolvedPaths({ items, basePath });
  const selectedNodeId = items.find((item) => item.id === selectedId)?.id
    ?? items.find((item) => item.entryId === initialEntryId)?.id
    ?? items[0]?.id
    ?? null;
  const selectedNode = items.find((item) => item.id === selectedNodeId) ?? null;
  const selectedTreeNode = selectedNodeId ? findTreeNodeById(tree, selectedNodeId) : null;
  const selectedDescendantCount = selectedTreeNode ? getDescendantIds(selectedTreeNode).size - 1 : 0;
  const moveTargetIds = selectedNodeId ? getMoveTargetIds({ items, nodeId: selectedNodeId }) : new Set<string>();
  const parentOptions = rows
    .filter((node) => moveTargetIds.has(node.id))
    .map((node) => ({ value: node.id, label: `${"　".repeat(node.depth)}${node.title}` }));
  const selectedSiblings = selectedNode?.parentId
    ? findTreeNodeById(tree, selectedNode.parentId)?.children ?? []
    : tree;
  const siblingIndex = selectedSiblings.findIndex((node) => node.id === selectedNodeId);
  const panelResolvedPath = selectedNode
    && (selectedNode.nodeType === CMS_NAVIGATION_NODE_TYPES.PAGE || selectedNode.slugSegment)
    ? resolvedPaths.get(selectedNode.id) ?? null
    : null;

  return {
    tree,
    rows,
    resolvedPaths,
    selectedNodeId,
    selectedNode,
    selectedDescendantCount,
    parentOptions,
    selectedSiblings,
    siblingIndex,
    panelResolvedPath,
  };
}

/** @aiPurpose Return the root-to-parent chain used to reveal a selected navigation node. @aiUsage Expand these IDs after selection or a subtree move, including newly added nodes. */
export function getNavigationAncestorIds({ items, nodeId }: { items: CmsNavigationEditorNode[]; nodeId: string }): string[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const ancestors: string[] = [];
  const visited = new Set([nodeId]);
  let node = byId.get(nodeId);
  while (node?.parentId && !visited.has(node.parentId)) {
    const parent = byId.get(node.parentId);
    if (!parent) {
      break;
    }
    ancestors.unshift(parent.id);
    visited.add(parent.id);
    node = parent;
  }
  return ancestors;
}

/** @aiPurpose Move a subtree one place among its siblings without changing parent. @aiUsage Keyboard and touch controls share the same moveNode ordering as drag/drop. */
export function moveNodeAmongSiblings({ items, nodeId, direction }: {
  items: CmsNavigationEditorNode[];
  nodeId: string;
  direction: "up" | "down";
}): CmsNavigationEditorNode[] {
  const tree = buildEditableTree(items);
  const node = items.find((item) => item.id === nodeId);
  if (!node) {
    return items;
  }
  const siblings = node.parentId ? findTreeNodeById(tree, node.parentId)?.children ?? [] : tree;
  const index = siblings.findIndex((item) => item.id === nodeId);
  const target = siblings[index + (direction === "up" ? -1 : 1)];
  return target ? moveNode({ items, draggedId: nodeId, targetId: target.id, position: direction === "up" ? "before" : "after" }) : items;
}

export function moveNodeToRoot({
  items,
  draggedId,
  position,
}: {
  items: CmsNavigationEditorNode[];
  draggedId: string;
  position: "start" | "end";
}): CmsNavigationEditorNode[] {
  const tree = buildEditableTree(items);
  const removedResult = removeNode(tree, draggedId);

  if (!removedResult.removedNode) {
    return items;
  }

  const nextRoots =
    position === "start"
      ? [removedResult.removedNode, ...removedResult.nextNodes]
      : [...removedResult.nextNodes, removedResult.removedNode];

  return serializeEditableTree(nextRoots);
}

export function getFlattenedVisibleRows(
  nodes: EditableTreeNode[],
  depth = 0
): Array<EditableTreeNode & { depth: number }> {
  return nodes.flatMap((node) => {
    const currentRow = { ...node, depth };
    const childRows = getFlattenedVisibleRows(node.children, depth + 1);
    return [currentRow, ...childRows];
  });
}

export function computeResolvedPaths({
  items,
  basePath,
}: {
  items: CmsNavigationEditorNode[];
  basePath: string;
}): Map<string, string> {
  const itemsById = new Map(items.map((item) => [item.id, item]));
  const cache = new Map<string, string>();

  const getPath = (item: CmsNavigationEditorNode): string => {
    if (cache.has(item.id)) {
      return cache.get(item.id) ?? "";
    }

    const normalizedSegment = item.slugSegment ? generateSlug(item.slugSegment) : "";
    const parentPath = item.parentId ? getPath(itemsById.get(item.parentId)!) : "";
    const path = normalizedSegment
      ? `${parentPath}/${normalizedSegment}`.replace(/\/{2,}/g, "/")
      : parentPath || "";

    cache.set(item.id, path);
    return path;
  };

  items.forEach((item) => {
    getPath(item);
  });

  return new Map(
    Array.from(cache.entries()).map(([id, path]) => [
      id,
      buildCmsResolvedPath({
        basePath,
        segments: [path],
      }),
    ])
  );
}

export function createTempId() {
  return `temp_${createRandomId()}`;
}
