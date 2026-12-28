/** @aiPurpose Supply cache cleanup with every observed public route, independent of sitemap policy. */
import "server-only";

import { collectInvalidationPaths, type SeoPageService } from "@xsaas/saas-server/modules/seo/pages/index.ts";



/** @aiUsage Noindex, unlisted and redirect routes still need their cached HTML withdrawn. */
export async function collectPublicPages({ pages }: { pages: Pick<SeoPageService, "readPublicDirectoryBasis"> }): Promise<readonly { pathname: string }[]> {
  const { directory } = await pages.readPublicDirectoryBasis();
  if (directory.completeness === "incomplete") {
    throw new Error("Public page directory unavailable", { cause: { code: "seo.source_unavailable", retryable: true } });
  }
  const paths = collectInvalidationPaths({ before: [], after: directory.pages, knownPaths: [] });
  return Array.from(new Set(paths.map((key) => key.pathname)), (pathname) => ({ pathname }));
}
