/** @aiPurpose Authorize and rate-limit admin checks before preparing one core basis or fetching public responses. */
import "server-only";

import { seoCheckPagesSchema, seoCheckSitemapSchema } from "@xsaas/saas-server/modules/seo/schemas/seo-check.schema.ts";
import type { SeoCheckDependencies } from "./ports";
import type { AdminDirectoryBasis, PageKey } from "../pages/contracts";
import { SEO_CHECK_ADMIN_LIMITS, type SeoCheckInput, type SeoCheckReport, type SeoCheckSelection, type SeoCheckService, type SeoSitemapObservation } from "./contracts";
import { createSeoCheckInput } from "./input";
import { checkSeoResponses, observeSeoSitemap } from "./responses";

const ADMIN_CHECKS_PER_MINUTE = 4;
const SITE_CHECKS_PER_MINUTE = 20;
const RATE_WINDOW_SECONDS = 60;

export function createSeoCheckService({ pages: directory, requireAdmin, checkRateLimit, now, transport, rateLimitExceeded }: SeoCheckDependencies): SeoCheckService {

  /** @aiUsage Reuse an existing server-owned basis, or read it once after authorization. */
  async function prepareAdminSeoCheckInput({ selection, basis }: {
    selection?: SeoCheckSelection; basis?: AdminDirectoryBasis;
  } = {}): Promise<SeoCheckInput> {
    await requireAdmin();
    const current = basis ?? await directory.readAdminDirectoryBasis();
    return createSeoCheckInput({ snapshot: current.directory, context: current.context, resolutions: current.rows.map((row) => row.seo), selection });
  }

  /** @aiUsage Thin admin actions pass PageKeys; client origins, credentials and limits are forbidden. */
  async function runAdminSeoResponseCheck({ pages }: { pages: readonly PageKey[] }): Promise<SeoCheckReport> {
    const parsed = seoCheckPagesSchema.parse({ pages });
    await authorizeCheck();
    const input = await prepareAdminSeoCheckInput({ selection: { pages: parsed.pages } });
    return checkSeoResponses({ input, transport, limits: SEO_CHECK_ADMIN_LIMITS });
  }

  /** @aiUsage Observe actual public XML against the full available core basis. */
  async function runAdminSeoSitemapCheck(): Promise<SeoSitemapObservation> {
    seoCheckSitemapSchema.parse({});
    await authorizeCheck();
    const input = await prepareAdminSeoCheckInput();
    return observeSeoSitemap({ input, transport, limits: SEO_CHECK_ADMIN_LIMITS });
  }

  async function authorizeCheck(): Promise<void> {
    const session = await requireAdmin();
    for (const bucket of [{ key: session.userId, limit: ADMIN_CHECKS_PER_MINUTE, identifier: "seo-check:admin" }, { key: "site", limit: SITE_CHECKS_PER_MINUTE, identifier: "seo-check:site" }]) {
      const result = await checkRateLimit({ key: bucket.key, options: { identifier: bucket.identifier, limit: bucket.limit, windowInSeconds: RATE_WINDOW_SECONDS } });
      if (!result.success) {
        throw rateLimitExceeded({ retryAfterSeconds: Math.max(1, result.reset - Math.floor(now() / 1000)) });
      }
    }
  }

  return { prepareInput: prepareAdminSeoCheckInput, checkPages: runAdminSeoResponseCheck, checkSitemap: runAdminSeoSitemapCheck };
}
