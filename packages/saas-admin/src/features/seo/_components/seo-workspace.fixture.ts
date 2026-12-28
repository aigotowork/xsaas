/** @aiPurpose Keep directory expectations and retained HTTP/XML evidence distinct in SEO scenarios. */
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import type { AdminInventoryResult, AdminPathChildrenResult, DirectoryBasis, PageFacts } from "@xsaas/saas-server/modules/seo/pages/index.ts";
import { resolveDirectorySeo, type SeoContext } from "@xsaas/saas-server/modules/seo/policy/index.ts";
import type { SeoCheckReport, SeoSitemapObservation } from "@xsaas/saas-server/modules/seo/checks/protocol/index.ts";

export const seoFixtureBasis: DirectoryBasis = {
  collectedAt: "2000-01-01T00:00:00.000Z",
  configurationRevision: "scenario-config",
  contentRelease: "scenario-release",
  completeness: "complete",
  sources: [{ sourceId: "scenario-docs", state: "complete", revision: "docs-1" }],
  diagnostics: [],
};

const context: SeoContext = {
  canonicalSiteUrl: "https://content.example.test",
  evaluatedAt: seoFixtureBasis.collectedAt,
  environment: "production",
  productionIndexingEnabled: true,
  enabledLocales: ENABLED_LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  sources: [{ sourceId: "scenario-docs", enabled: true }],
  conflictedKeys: [],
  collections: [{ collection: "guides", indexing: "allow", sitemap: "include" }],
  defaults: { siteName: "Documentation fixture", titleTemplate: "%s", title: "Documentation fixture" },
};

const page: PageFacts = {
  candidate: { source: { kind: "mdx", sourceId: "scenario-docs", recordId: "publishing-guide" }, contentLocale: DEFAULT_LOCALE },
  translationGroupId: "publishing-guide",
  collection: "guides",
  kind: "docs-article",
  publication: { state: "published" },
  access: "public",
  route: { state: "served", key: { pathname: "/docs/publishing-guide", locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "real" },
  title: "Publishing guide",
  description: "Review content and inspect its public result.",
  contentPresence: "present",
  seo: {},
};

const [resolution] = resolveDirectorySeo({ pages: [page], context });

export const seoFixtureInventory: AdminInventoryResult = {
  basis: seoFixtureBasis,
  rows: [{ page, seo: resolution, conflicts: [], locator: { candidate: page.candidate, repositoryPath: "content/docs/publishing-guide.mdx" } }],
  total: { state: "known", value: 1 },
  filteredTotal: { state: "known", value: 1 },
  summary: { indexable: { state: "known", value: 1 }, inSitemap: { state: "known", value: 1 } },
  offset: 0,
  limit: 10,
  hasMoreObserved: false,
};

export const seoFixtureTree: AdminPathChildrenResult = {
  basis: seoFixtureBasis,
  rows: [{ pathname: "/docs", segment: "docs", directCount: { state: "known", value: 0 }, descendantCount: { state: "known", value: 1 }, indexableCount: { state: "known", value: 1 }, sitemapCount: { state: "known", value: 1 } }],
  selfCount: { state: "known", value: 0 },
  unassignedCount: { state: "known", value: 0 },
  totalGroups: { state: "known", value: 1 },
  offset: 0,
  limit: 10,
  hasMoreObserved: false,
};

const basis = {
  rulesVersion: "scenario-rules",
  directoryBasis: seoFixtureBasis,
  environment: context.environment,
  canonicalSiteUrl: context.canonicalSiteUrl,
};

export const seoFixtureSitemap: SeoSitemapObservation = {
  observationId: "xml-retained-fixture",
  basis,
  fetchedAt: seoFixtureBasis.collectedAt,
  displayUntil: "2000-01-01T00:15:00.000Z",
  requestUrl: `${context.canonicalSiteUrl}/sitemap.xml`,
  finalUrl: `${context.canonicalSiteUrl}/sitemap.xml`,
  status: 200,
  redirects: [],
  contentType: "application/xml",
  bodyComplete: false,
  xmlValid: "unverified",
  entries: [],
  totalParsed: 0,
  entriesTruncated: false,
  cache: {},
  differences: { state: "partial", missing: [], unexpected: [], duplicates: [], mismatched: [] },
  failure: "body_limit",
};

export const seoFixtureReport: SeoCheckReport = {
  schemaVersion: "seo-check-report/1",
  reportId: "http-retained-fixture",
  basis,
  startedAt: seoFixtureBasis.collectedAt,
  finishedAt: seoFixtureBasis.collectedAt,
  displayUntil: "2000-01-01T00:15:00.000Z",
  execution: "partial",
  issueCounts: { fatal: 0, error: 1, warning: 0, unverified: 1 },
  issues: [
    { ruleId: "html.title", level: "error", targetId: "publishing-guide", candidate: page.candidate, pageKey: resolution.key, expected: page.title, actual: "Outdated guide", observationIds: ["http-fixture"] },
    { ruleId: "html.body_incomplete", level: "unverified", targetId: "publishing-guide", observationIds: ["http-fixture"] },
  ],
  observations: [{ observationId: "http-fixture", targetId: "publishing-guide", profile: "standard", requestUrl: resolution.canonical ?? context.canonicalSiteUrl, finalUrl: resolution.canonical ?? context.canonicalSiteUrl, startedAt: seoFixtureBasis.collectedAt, finishedAt: seoFixtureBasis.collectedAt, redirects: [], status: 200, headers: {}, bytesRead: 1024, bodyComplete: false, durationMs: 20, failure: "body_limit" }],
  retention: "caller-owned",
  coverage: { knownTargets: { state: "unknown", observed: 1, reason: "incomplete" }, selectedTargets: 1, checkedTargets: 0, unverifiedTargets: 1, requestsUsed: 1, truncated: true, omissions: ["response.body_limit"] },
};
