import type { ContentSummary } from "../contracts";
import type { DocsNavigationNode } from "./contracts";

export function flattenDocsNavigation(nodes: readonly DocsNavigationNode[]): DocsNavigationNode[] {
  return nodes.flatMap((node) => [node, ...flattenDocsNavigation(node.children)]);
}

export function fileDocsNavigation(items: readonly ContentSummary[]): DocsNavigationNode[] {
  return items.flatMap(({ facts }) => {
    if (facts.candidate.source.kind !== "mdx" || facts.publication.state !== "published"
      || facts.access !== "public" || facts.route.state !== "served" || facts.route.rendition !== "real") {
      return [];
    }
    return [{
      id: JSON.stringify(facts.candidate), title: facts.title, description: facts.description,
      resolvedPath: facts.route.key.pathname, nodeType: "page", children: [],
    }];
  });
}

export function selectDocsPosition({ nodes, pathname }: { nodes: readonly DocsNavigationNode[]; pathname: string }) {
  const sequence = flattenDocsNavigation(nodes).filter((node) => node.nodeType === "page" && node.resolvedPath);
  const unique = sequence.filter((node, index) => sequence.findIndex((item) => item.resolvedPath === node.resolvedPath) === index);
  const index = unique.findIndex((node) => node.resolvedPath === pathname);
  return {
    breadcrumbs: findAncestors({ nodes, pathname }) ?? [],
    previous: index > 0 ? unique[index - 1] : undefined,
    next: index >= 0 ? unique[index + 1] : undefined,
  };
}

function findAncestors({ nodes, pathname }: { nodes: readonly DocsNavigationNode[]; pathname: string }): DocsNavigationNode[] | null {
  for (const node of nodes) {
    if (node.resolvedPath === pathname) {
      return [];
    }
    const ancestors = findAncestors({ nodes: node.children, pathname });
    if (ancestors) {
      return [node, ...ancestors];
    }
  }
  return null;
}
