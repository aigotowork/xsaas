import { generateSlug } from "@xsaas/saas-server/runtime/utils/slugify.ts";
import { assembleNavigationTree } from "./cms-navigation-tree";

export function normalizeCmsResolvedPath(path: string | null | undefined): string {
  const normalized = (path ?? "")
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .replace(/\/{2,}/g, "/")
    .toLowerCase();

  return normalized ? `/${normalized}` : "/";
}

export function buildCmsResolvedPath({
  basePath,
  segments,
}: {
  basePath: string;
  segments: Array<string | null | undefined>;
}): string {
  const normalizedSegments = segments.filter(Boolean).join("/");
  return normalizeCmsResolvedPath(`${basePath}/${normalizedSegments}`);
}

export function normalizeSlugSegment(slugSegment: string | null | undefined): string | null {
  return slugSegment ? generateSlug(slugSegment) || null : null;
}

export function hydrateCmsNavigationPaths<TNode extends CmsPathNode>({ items, basePath }: {
  items: readonly TNode[]; basePath: string;
}): TNode[] {
  const tree = assembleNavigationTree(new Map<string, CmsPathTreeNode>(items.map((item) => [item.id, {
    id: item.id, parentId: item.parentId, slugSegment: item.slugSegment, resolvedPath: item.resolvedPath, sortOrder: 0, children: [],
  }])));
  const paths = new Map<string, string | null>();
  collectHydratedPaths({ nodes: tree, basePath, ancestorSegments: [], paths });
  return items.map((item) => ({ ...item, resolvedPath: paths.get(item.id) ?? item.resolvedPath }));
}

function collectHydratedPaths({ nodes, basePath, ancestorSegments, paths }: {
  nodes: CmsPathTreeNode[]; basePath: string; ancestorSegments: string[]; paths: Map<string, string | null>;
}): void {
  for (const node of nodes) {
    const slugSegment = normalizeSlugSegment(node.slugSegment);
    const segments = slugSegment ? [...ancestorSegments, slugSegment] : ancestorSegments;
    paths.set(node.id, node.resolvedPath ?? (slugSegment ? buildCmsResolvedPath({ basePath, segments }) : null));
    collectHydratedPaths({ nodes: node.children, basePath, ancestorSegments: segments, paths });
  }
}

interface CmsPathNode {
  id: string;
  parentId: string | null;
  slugSegment: string | null;
  resolvedPath: string | null;
}

interface CmsPathTreeNode extends CmsPathNode {
  sortOrder: number;
  children: CmsPathTreeNode[];
}
