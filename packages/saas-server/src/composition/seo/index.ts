/** @aiPurpose Supply live access, content facts, deployment policy and check transport. */
import "server-only";
import { cache } from "react";
import { contentConfig } from "@xsaas/app/config/content-sources.ts";
import { SITE_NAME, SITE_URL } from "@xsaas/app/config/constants.ts";
import { isLocalHostname } from "@xsaas/saas-server/contracts/policy.ts";
import { SEO_INDEXING_ENABLED } from "@xsaas/app/config/seo.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { landingmetaMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createSeoPageService, type SeoPageService } from "@xsaas/saas-server/modules/seo/pages/index.ts";

import { createSeoCheckService, type SeoCheckService } from "@xsaas/saas-server/modules/seo/checks/index.ts";
import { requireAdmin } from "@xsaas/saas-server/composition/identity/current-session.ts";
import { RateLimitError } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";
import { checkRateLimit } from "@xsaas/saas-cloudflare/runtime/rate-limit.ts";
import { createApplicationContentService } from "../content/index";

export const createApplicationSeoPageService = cache(function createApplicationSeoPageService(): SeoPageService {
  return createSeoPageService({
    readContentFacts: createApplicationContentService().collectPageFacts,
    requireAdmin, now: Date.now,
    settings: {
      siteName: SITE_NAME, siteUrl: SITE_URL, indexingEnabled: SEO_INDEXING_ENABLED,
      enabledLocales: ENABLED_LOCALES, defaultLocale: DEFAULT_LOCALE,
      collections: Object.entries(contentConfig.collections).map(([collection, value]) => ({ collection, indexing: value.indexing, sitemap: value.sitemap })),
    },
    readDefaultDescription: async ({ locale }) => (await getMessages({ locale, module: landingmetaMessages })).description(),
  });
});

export function createApplicationSeoCheckService(): SeoCheckService {
  const origin = new URL(SITE_URL);
  return createSeoCheckService({
    pages: createApplicationSeoPageService(), requireAdmin, checkRateLimit, now: Date.now,
    rateLimitExceeded: ({ retryAfterSeconds }) => new RateLimitError(retryAfterSeconds),
    transport: { now: Date.now, fetchOrigin: origin.origin, runtimeKind: isLocalHostname(origin.hostname) ? "local" : "worker", fetch: globalThis.fetch.bind(globalThis) },
  });
}
