import { normalizeCmsResolvedPath } from "./cms-paths";
import { flattenCmsNavigationTree, type CmsNavigationTreeNode } from "./cms-navigation-tree-query";
import { CMS_NAVIGATION_NODE_TYPES } from "@xsaas/saas-server/modules/cms/model/index.ts";
export function getCmsNavigationNodeByResolvedPath({
  path,
  nodes,
}: {
  path: string;
  nodes: CmsNavigationTreeNode[];
}): CmsNavigationTreeNode | null {
  const normalizedPath = normalizeCmsResolvedPath(path);
  return flattenCmsNavigationTree(nodes).find((node) => node.resolvedPath === normalizedPath) ?? null;
}

// Navigation attaches to the default-locale anchor row's `entryId`, but every locale sibling shares the
// anchor's `(collection, slug)`. Resolving by the hydrated `node.entry.slug` therefore treats a translation
// as in-navigation whenever its anchor is, instead of missing because the translation row has a different id.
export function getCmsNavigationNodeByEntrySlug({
  slug,
  nodes,
}: {
  slug: string;
  nodes: CmsNavigationTreeNode[];
}): CmsNavigationTreeNode | null {
  return flattenCmsNavigationTree(nodes).find((node) => node.entry?.slug === slug) ?? null;
}

export function getCmsNavigationAncestors({
  nodeId,
  nodes,
}: {
  nodeId: string;
  nodes: CmsNavigationTreeNode[];
}): CmsNavigationTreeNode[] {
  const nodesById = new Map(flattenCmsNavigationTree(nodes).map((node) => [node.id, node]));
  const chain = getTreeAncestorChain({
    nodeId,
    nodesById,
  });

  return chain.slice(0, -1);
}

export function getCmsNavigationPrevNext({
  currentNodeId,
  nodes,
}: {
  currentNodeId: string;
  nodes: CmsNavigationTreeNode[];
}): {
  previous: CmsNavigationTreeNode | null;
  next: CmsNavigationTreeNode | null;
} {
  const pageNodes = flattenCmsNavigationTree(nodes).filter(
    (node) => node.nodeType === CMS_NAVIGATION_NODE_TYPES.PAGE && node.entry
  );
  const currentIndex = pageNodes.findIndex((node) => node.id === currentNodeId);

  return {
    previous: currentIndex > 0 ? pageNodes[currentIndex - 1] : null,
    next:
      currentIndex >= 0 && currentIndex < pageNodes.length - 1
        ? pageNodes[currentIndex + 1]
        : null,
  };
}

function getTreeAncestorChain({
  nodeId,
  nodesById,
}: {
  nodeId: string;
  nodesById: Map<string, CmsNavigationTreeNode>;
}): CmsNavigationTreeNode[] {
  const chain: CmsNavigationTreeNode[] = [];
  let current = nodesById.get(nodeId) ?? null;

  while (current) {
    chain.unshift(current);
    current = current.parentId ? nodesById.get(current.parentId) ?? null : null;
  }

  return chain;
}

