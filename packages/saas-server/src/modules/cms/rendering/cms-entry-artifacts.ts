import "server-only";

import type { JSONContent } from "@tiptap/core";

import { extractTableOfContents } from "@xsaas/saas-server/modules/cms/rendering/extract-table-of-contents.ts";
import {
  buildTableOfContentsTree,
  type TableOfContentsItem,
  type TableOfContentsNode,
} from "@xsaas/saas-server/modules/cms/rendering/table-of-contents-tree.ts";

export interface CmsHtmlArtifacts {
  html: string;
  tableOfContents: TableOfContentsItem[];
  tableOfContentsTree: TableOfContentsNode[];
}

// The renderer stays behind a dynamic import so the TipTap static renderer never
// reaches a hot path that does not render an entry body.
export async function buildCmsHtmlArtifacts({ content }: {
  content: JSONContent;
}): Promise<CmsHtmlArtifacts> {
  const tableOfContents = extractTableOfContents(content);
  const { renderCmsContentToHtml } = await import("@xsaas/saas-server/modules/cms/rendering/render-cms-html.ts");

  return {
    html: renderCmsContentToHtml({ content }),
    tableOfContents,
    tableOfContentsTree: buildTableOfContentsTree(tableOfContents),
  };
}

// "use cache" keys on arguments, so a cached loader must take the renderer build id
// and keep it read. A new renderer must not serve markup an old one produced.
export function keepRendererBuildIdInCacheKey(rendererBuildId: string): void {
  void rendererBuildId;
}
