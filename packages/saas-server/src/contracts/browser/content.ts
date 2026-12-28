/** @aiPurpose Declare private content browser operations without publishing HTTP or credential endpoints. */
import { type } from "@orpc/contract";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";

import { seoCheckPagesSchema, seoCheckSitemapSchema } from "@xsaas/saas-server/modules/seo/schemas/seo-check.schema.ts";
import { docsSearchQuerySchema } from "@xsaas/saas-server/contracts/schemas/docs-search.schema.ts";
import type { SeoCheckReport, SeoSitemapObservation } from "@xsaas/saas-server/modules/seo/checks/index.ts";
import type { DocsSearchResult } from "@xsaas/saas-server/modules/content/docs/index.ts";

/** @aiPurpose Preserve native typed browser projections. @aiUsage Bind with implement; typed outputs are compile-time contracts, not runtime output validators. */
export const contentContract = {
  checkAdminSeoPages: browserOperation({ operationId: "checkAdminSeoPages", serverAction: "content", auth: "admin", input: seoCheckPagesSchema, output: type<SeoCheckReport>() }),
  checkAdminSeoSitemap: browserOperation({ operationId: "checkAdminSeoSitemap", serverAction: "content", auth: "admin", input: seoCheckSitemapSchema, output: type<SeoSitemapObservation>() }),
  // Localized UI navigation consumes relative links; the public HTTP projection returns absolute URLs.
  searchDocs: browserOperation({ operationId: "searchDocs", serverAction: "content", auth: "none", rateLimit: "DOCS_SEARCH", input: docsSearchQuerySchema, output: type<{ results: DocsSearchResult[] }>() }),
};
