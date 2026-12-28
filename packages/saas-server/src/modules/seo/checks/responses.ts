/** @aiPurpose Compare actual public XML and HTML responses with the frozen core SEO expectations. */
import { absoluteLocalizedUrl } from "@xsaas/i18n/absolute-localized-url.ts";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";
import type { PageFacts } from "../pages/contracts";
import { candidateRefKey } from "../pages/identity";
import { SEO_CHECK_DISPLAY_MS, SEO_CHECK_REPORT_MAX_BYTES, type SeoCheckInput, type SeoCheckIssue, type SeoCheckLimits, type SeoCheckReport, type SeoCheckSelection, type SeoCheckTransport, type SeoSitemapObservation } from "./contracts";
import { createSeoHttpSession, isSeoUrlInScope, type SeoHttpSession } from "./http";
import { isSeoCheckPagePublic, selectSeoCheckPages } from "./input";
import { compareSeoPageResponse, compareSeoAssets } from "./comparison";
import { parseSeoHtml } from "./parsing/html";
import { parseSeoSitemap, type SeoSitemapResult } from "./parsing/sitemap";
import { evaluateSeoRules, finalizeSeoCheckReport } from "./rules";

/** @aiUsage Fetch actual sitemap.xml; never substitute a sitemap builder for HTTP evidence. */
export async function observeSeoSitemap({ input, transport, limits, signal }: {
  input: SeoCheckInput; transport: SeoCheckTransport; limits: Readonly<SeoCheckLimits>; signal?: AbortSignal;
}): Promise<SeoSitemapObservation> {
  const session = createSession({ input, transport, limits, signal });
  const observation = await readSitemap({ input, session, limits });
  while (new TextEncoder().encode(JSON.stringify(observation)).byteLength > SEO_CHECK_REPORT_MAX_BYTES) {
    observation.entries = observation.entries.slice(0, Math.floor(observation.entries.length / 2));
    observation.entriesTruncated = true;
    for (const key of ["missing", "unexpected", "duplicates", "mismatched"] as const) {
      observation.differences[key] = observation.differences[key].slice(0, Math.floor(observation.differences[key].length / 2));
    }
  }
  return observation;
}

/** @aiUsage Run the same bounded public checks from CLI or an authorized server wrapper. */
export async function checkSeoResponses({ input, selection, transport, limits, signal }: {
  input: SeoCheckInput; selection?: SeoCheckSelection; transport: SeoCheckTransport;
  limits: Readonly<SeoCheckLimits>; signal?: AbortSignal;
}): Promise<SeoCheckReport> {
  const boundedSelection = { ...selection, limit: Math.min(selection?.limit ?? limits.maxPages, limits.maxPages) };
  const selected = selectSeoCheckPages({ pages: input.pages, selection: boundedSelection, inputId: input.inputId });
  const report = evaluateSeoRules({ now: transport.now, input, selection: boundedSelection });
  const issues: SeoCheckIssue[] = [];
  const session = createSession({ input, transport, limits, signal });
  const sitemap = await readSitemap({ input, session, limits });
  addSitemapIssues({ sitemap, issues });
  const robotsUrl = machineUrl({ input, pathname: "/robots.txt" });
  const robots = await session.fetch({ url: robotsUrl, targetId: "robots", profile: "standard", maxBytes: limits.maxBodyBytes, accept: "text/plain" });
  const seoById = new Map(input.resolutions.map((seo) => [candidateRefKey(seo.candidate), seo]));
  const results = await mapInBatches({
    items: selected.pages, batchSize: limits.concurrency,
    fn: async (page) => {
      const targetId = candidateRefKey(page.candidate);
      const seo = seoById.get(targetId);
      if (!seo || !isSeoCheckPagePublic(page)) {
        issues.push({ ruleId: "http.target_unavailable", level: "unverified", targetId, candidate: page.candidate, observationIds: [] });
        return false;
      }
      const url = pageUrl({ page, input });
      let complete = true;
      for (const profile of ["standard", "html-limited"] as const) {
        const result = await session.fetch({ url, targetId, profile, maxBytes: limits.maxBodyBytes, accept: "text/html" });
        if (result.observation.bodyComplete && !result.observation.failure && result.observation.headers["content-type"]?.includes("text/html")) {
          result.observation.html = parseSeoHtml({ html: result.text, url });
        }
        const pageIssues = compareSeoPageResponse({ page, seo, observation: result.observation, robots, canonicalSiteUrl: input.basis.canonicalSiteUrl });
        issues.push(...pageIssues);
        complete &&= result.observation.bodyComplete && !result.observation.failure && !result.observation.html?.truncated;
      }
      return complete;
    },
  });
  // Check only declared alternates/assets and already selected link destinations, without crawling.
  await compareSeoAssets({ input, pages: selected.pages, session, limits, issues });
  const omissions = [...report.coverage.omissions];
  if (sitemap.differences.state !== "comparable") {
    omissions.push("sitemap-comparison-partial");
  }
  if (session.failure) {
    omissions.push(session.failure);
  }
  const unverifiedTargets = results.filter((complete) => !complete).length;
  const partial = report.execution === "partial" || unverifiedTargets > 0 || omissions.length > 0
    || issues.some((issue) => issue.level === "unverified");
  return finalizeSeoCheckReport({ now: transport.now, report: {
    ...report, execution: signal?.aborted ? "cancelled" : partial ? "partial" : "completed",
    issues: [...report.issues, ...issues], observations: session.observations, sitemap,
    coverage: {
      ...report.coverage, checkedTargets: selected.pages.length - unverifiedTargets,
      unverifiedTargets, requestsUsed: session.requestsUsed, omissions: [...new Set(omissions)],
    },
  }, previousReport: report });
}

function createSession({ input, transport, limits, signal }: {
  input: SeoCheckInput; transport: SeoCheckTransport; limits: Readonly<SeoCheckLimits>; signal?: AbortSignal;
}): SeoHttpSession {
  const allowedUrls = new Set<string>([machineUrl({ input, pathname: "/sitemap.xml" }), machineUrl({ input, pathname: "/robots.txt" })]);
  const privateUrls = new Set(input.pages.filter((page) => page.route.state !== "unmapped" && !isSeoCheckPagePublic(page)).map((page) => pageUrl({ page, input })));
  const seoById = new Map(input.resolutions.map((seo) => [candidateRefKey(seo.candidate), seo]));
  for (const page of input.pages) {
    if (!isSeoCheckPagePublic(page) || privateUrls.has(pageUrl({ page, input }))) {
      continue;
    }
    allowedUrls.add(pageUrl({ page, input }));
    const seo = seoById.get(candidateRefKey(page.candidate));
    for (const asset of [seo?.markdownAlternate?.url, seo?.social.image?.url]) {
      if (asset && isSeoUrlInScope({ url: asset, canonicalSiteUrl: input.basis.canonicalSiteUrl }) && !privateUrls.has(asset)) {
        allowedUrls.add(asset);
      }
    }
  }
  return createSeoHttpSession({ canonicalSiteUrl: input.basis.canonicalSiteUrl, transport, limits, allowedUrls, signal });
}

async function readSitemap({ input, session, limits }: { input: SeoCheckInput; session: SeoHttpSession; limits: Readonly<SeoCheckLimits> }): Promise<SeoSitemapObservation> {
  const result = await session.fetch({ url: machineUrl({ input, pathname: "/sitemap.xml" }), targetId: "sitemap", profile: "standard", maxBytes: limits.maxXmlBytes, accept: "application/xml,text/xml" });
  const { observation } = result;
  const parsed = observation.bodyComplete && observation.status === 200 && !observation.failure
    ? parseSeoSitemap({ xml: result.text, maxEntries: limits.maxXmlEntries }) : undefined;
  const entries = parsed?.entries.map((entry) => ({
    loc: entry.loc, lastmod: entry.lastmod,
    alternates: Object.fromEntries(entry.alternates.map((alternate) => [alternate.language, alternate.url])),
  })) ?? [];
  const differences = compareSitemapEntries({ input, parsed, entries });
  const fetchedAt = observation.finishedAt;
  return {
    observationId: observation.observationId, basis: input.basis, fetchedAt,
    displayUntil: new Date(Date.parse(fetchedAt) + SEO_CHECK_DISPLAY_MS).toISOString(),
    requestUrl: observation.requestUrl, finalUrl: observation.finalUrl, status: observation.status, redirects: observation.redirects,
    contentType: observation.headers["content-type"], bodyComplete: observation.bodyComplete,
    xmlValid: parsed ? parsed.error === "unsupported_sitemap_index" || parsed.truncated && !parsed.valid ? "unverified" : parsed.valid : "unverified",
    entries, totalParsed: parsed?.totalParsed ?? 0, entriesTruncated: parsed?.truncated ?? !observation.bodyComplete,
    cache: Object.fromEntries(Object.entries(observation.headers).filter(([name]) => ["cache-control", "age", "cf-cache-status", "vary", "date"].includes(name))),
    differences,
    failure: observation.failure ?? parsed?.error,
  };
}

function compareSitemapEntries({ input, parsed, entries }: {
  input: SeoCheckInput; parsed?: SeoSitemapResult; entries: SeoSitemapObservation["entries"];
}): SeoSitemapObservation["differences"] {
  const comparable = parsed?.valid && !parsed.truncated && input.scope.kind === "whole-directory"
    && input.basis.directoryBasis.completeness === "complete";
  const expected = new Map(input.resolutions.filter((seo) => seo.includeInSitemap && seo.canonical).map((seo) => [seo.canonical, seo]));
  const excluded = new Set(input.resolutions.filter((seo) => !seo.includeInSitemap && seo.key).map((seo) => absoluteLocalizedUrl({
    ...seo.key!, baseUrl: input.basis.canonicalSiteUrl,
  })));
  const observed = new Set<string>();
  const duplicates: string[] = [];
  const unexpected: string[] = [];
  const mismatched: string[] = [];
  for (const [index, entry] of entries.entries()) {
    if (observed.has(entry.loc)) {
      duplicates.push(entry.loc);
    }
    observed.add(entry.loc);
    if (isUnexpectedSitemapEntry({ url: entry.loc, comparable: Boolean(comparable), expected, excluded, canonicalSiteUrl: input.basis.canonicalSiteUrl })) {
      unexpected.push(entry.loc);
    }
    const seo = expected.get(entry.loc);
    if (seo && sitemapFieldsMismatch({ entry, seo, alternateCount: parsed?.entries[index].alternates.length })) {
      mismatched.push(entry.loc);
    }
  }
  return {
      state: comparable ? "comparable" : parsed?.valid ? "partial" : "unverified",
      missing: comparable ? [...expected.keys()].filter((url): url is string => url !== undefined && !observed.has(url)) : [],
      unexpected: [...new Set(unexpected)], duplicates: [...new Set(duplicates)], mismatched: [...new Set(mismatched)],
  };
}

function isUnexpectedSitemapEntry({ url, comparable, expected, excluded, canonicalSiteUrl }: {
  url: string; comparable: boolean; expected: ReadonlyMap<string | undefined, unknown>; excluded: ReadonlySet<string>; canonicalSiteUrl: string;
}): boolean {
  return (comparable && !expected.has(url)) || excluded.has(url) || !isSeoUrlInScope({ url, canonicalSiteUrl });
}

function sitemapFieldsMismatch({ entry, seo, alternateCount }: {
  entry: SeoSitemapObservation["entries"][number]; seo: SeoCheckInput["resolutions"][number]; alternateCount?: number;
}): boolean {
  return entry.lastmod !== seo.lastModified || !sameLanguages({ expected: seo.languages, actual: entry.alternates })
    || Object.keys(entry.alternates).length !== alternateCount;
}

function addSitemapIssues({ sitemap, issues }: { sitemap: SeoSitemapObservation; issues: SeoCheckIssue[] }): void {
  const base = { targetId: "sitemap", observationIds: [sitemap.observationId] };
  if (sitemap.failure || sitemap.xmlValid !== true) {
    issues.push({ ...base, ruleId: "sitemap.unreadable", level: sitemap.xmlValid === false ? "fatal" : "unverified", actual: sitemap.failure });
  }
  if (sitemap.status !== undefined && sitemap.status !== 200) {
    issues.push({ ...base, ruleId: "sitemap.status", level: "error", expected: "200", actual: String(sitemap.status) });
  }
  if (sitemap.bodyComplete && !/(?:application|text)\/xml/iu.test(sitemap.contentType ?? "")) {
    issues.push({ ...base, ruleId: "sitemap.content_type", level: "error", actual: sitemap.contentType });
  }
  for (const difference of ["missing", "unexpected", "duplicates", "mismatched"] as const) {
    for (const url of sitemap.differences[difference]) {
      issues.push({ ...base, targetId: url.slice(0, 2048), ruleId: `sitemap.${difference}`, level: "error", actual: url.slice(0, 2048) });
    }
  }
}

function machineUrl({ input, pathname }: { input: SeoCheckInput; pathname: string }): string {
  return `${input.basis.canonicalSiteUrl.replace(/\/$/u, "")}${pathname}`;
}
function pageUrl({ page, input }: { page: PageFacts; input: SeoCheckInput }): string {
  return page.route.state === "unmapped" ? "" : absoluteLocalizedUrl({ ...page.route.key, baseUrl: input.basis.canonicalSiteUrl });
}
function sameLanguages({ expected, actual }: { expected: Readonly<Record<string, string>>; actual: Readonly<Record<string, string>> }): boolean {
  return Object.keys(expected).length === Object.keys(actual).length && Object.entries(expected).every(([key, value]) => actual[key] === value);
}
