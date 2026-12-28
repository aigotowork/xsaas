import "server-only";

import type { MetadataRoute } from "next";

import { CMS_DATA_CACHE_TTL } from "@xsaas/saas-server/runtime/policy/cache/data-cache.ts";
import { buildSitemapArtifact } from "@xsaas/saas-server/modules/seo/output/index.ts";
import { CACHE_TAGS, setCacheScope } from "@xsaas/saas-cloudflare/runtime/cache.ts";

// Vinext statically imports sitemap.ts into the Worker entry. Keep source readers behind
// this remote cache boundary so a cache hit never loads content repositories.
export async function buildSitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache: remote";
  setCacheScope({ tags: [CACHE_TAGS.SITEMAP], ttl: CMS_DATA_CACHE_TTL });

  const { createApplicationSeoPageService } = await import("@xsaas/saas-server/composition/seo/index.ts");
  const artifact = buildSitemapArtifact(await createApplicationSeoPageService().readPublicDirectoryBasis());
  if (artifact.state === "unavailable") {
    throw new Error(`Sitemap unavailable: ${artifact.code}`, { cause: artifact });
  }
  return artifact.entries;
}
