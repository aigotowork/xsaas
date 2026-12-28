import { loadEnv } from "vite";

import { resolveConfig } from "@xsaas/app/config/resolve.ts";
import { parseWranglerConfig } from "../utils/parse-wrangler.mjs";
import { resolveApplicationContext, type ApplicationContext } from "../application/context.mjs";

export function readSiteBuildConfig({ mode, context = resolveApplicationContext() }: { mode: string; context?: ApplicationContext }): { cmsEnabled: boolean; seoIndexingEnabled: boolean } {
  const vars = parseWranglerConfig({ context }).vars;
  const environment = {
    FEATURE_CMS_ENABLED: typeof vars?.FEATURE_CMS_ENABLED === "string" ? vars.FEATURE_CMS_ENABLED : undefined,
    FEATURE_SEO_INDEXING_ENABLED: typeof vars?.FEATURE_SEO_INDEXING_ENABLED === "string" ? vars.FEATURE_SEO_INDEXING_ENABLED : undefined,
    ...loadEnv(mode, context.hostRoot, ["FEATURE_CMS_ENABLED", "FEATURE_SEO_INDEXING_ENABLED"]),
    ...(process.env.FEATURE_CMS_ENABLED === undefined ? {} : { FEATURE_CMS_ENABLED: process.env.FEATURE_CMS_ENABLED }),
    ...(process.env.FEATURE_SEO_INDEXING_ENABLED === undefined ? {} : { FEATURE_SEO_INDEXING_ENABLED: process.env.FEATURE_SEO_INDEXING_ENABLED }),
  };
  const config = resolveConfig({ environment });

  return { cmsEnabled: config.cms.enabled, seoIndexingEnabled: config.seo.indexingEnabled };
}
