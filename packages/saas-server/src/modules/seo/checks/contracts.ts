/** @aiPurpose Share bounded, caller-owned SEO check inputs and actual response evidence. */
import type { CandidateRef, DirectoryBasis, InventoryCount, PageFacts, PageKey } from "../pages/contracts";
import type { SeoContext, SeoResolution } from "../policy/contracts";
import type { SeoHtmlResult } from "./parsing/html";

export const SEO_CHECK_RULES_VERSION = "1";
export const SEO_CHECK_INPUT_MAX_PAGES = 10_000;
export const SEO_CHECK_INPUT_MAX_BYTES = 10 * 1024 * 1024;
export const SEO_CHECK_REPORT_MAX_ISSUES = 1_000;
export const SEO_CHECK_REPORT_MAX_BYTES = 2 * 1024 * 1024;
export const SEO_CHECK_DISPLAY_MS = 15 * 60 * 1000;
export const SEO_CHECK_ADMIN_MAX_PAGES = 8;

export interface SeoCheckSelection {
  pages?: readonly PageKey[];
  candidates?: readonly CandidateRef[];
  cursor?: string;
  limit?: number;
}

export interface SeoCheckBasis {
  rulesVersion: string;
  directoryBasis: DirectoryBasis;
  environment: SeoContext["environment"];
  canonicalSiteUrl: string;
}

export interface SeoCheckInput {
  schemaVersion: "seo-check-input/1";
  inputId: string;
  capturedAt: string;
  basis: SeoCheckBasis;
  pages: readonly PageFacts[];
  resolutions: readonly SeoResolution[];
  scope: { kind: "whole-directory" | "selection"; total: InventoryCount; omissions: readonly string[] };
}

export type SeoCheckLevel = "fatal" | "error" | "warning" | "unverified";
export interface SeoCheckIssue {
  ruleId: string;
  level: SeoCheckLevel;
  targetId: string;
  candidate?: CandidateRef;
  pageKey?: PageKey;
  expected?: string;
  actual?: string;
  observationIds: readonly string[];
}

export interface SeoCheckLimits {
  maxPages: number;
  maxRequests: number;
  concurrency: number;
  deadlineMs: number;
  requestTimeoutMs: number;
  maxRedirects: number;
  maxBodyBytes: number;
  maxXmlBytes: number;
  maxImageBytes: number;
  maxTotalBytes: number;
  maxXmlEntries: number;
}

export const SEO_CHECK_ADMIN_LIMITS: Readonly<SeoCheckLimits> = {
  maxPages: SEO_CHECK_ADMIN_MAX_PAGES, maxRequests: 32, concurrency: 2,
  deadlineMs: 8_000, requestTimeoutMs: 4_000, maxRedirects: 5,
  maxBodyBytes: 2 * 1024 * 1024, maxXmlBytes: 10 * 1024 * 1024,
  maxImageBytes: 5 * 1024 * 1024, maxTotalBytes: 16 * 1024 * 1024, maxXmlEntries: 200,
};
export const SEO_CHECK_CLI_LIMITS: Readonly<SeoCheckLimits> = {
  ...SEO_CHECK_ADMIN_LIMITS, maxPages: 2_000, maxRequests: 2_000, concurrency: 4,
  deadlineMs: 180_000, requestTimeoutMs: 10_000, maxTotalBytes: 64 * 1024 * 1024, maxXmlEntries: 50_000,
};

export interface SeoCheckTransport {
  now(): number;
  fetchOrigin: string;
  runtimeKind: "worker" | "local" | "node";
  fetch: typeof fetch;
}

export interface SeoHttpObservation {
  observationId: string;
  targetId: string;
  profile: "standard" | "html-limited";
  requestUrl: string;
  finalUrl: string;
  startedAt: string;
  finishedAt: string;
  redirects: readonly { url: string; status: number; location: string }[];
  status?: number;
  headers: Record<string, string>;
  bytesRead: number;
  bodyComplete: boolean;
  durationMs: number;
  failure?: string;
  html?: SeoHtmlResult;
}

interface SeoSitemapEntry {
  loc: string;
  lastmod?: string;
  alternates: Readonly<Record<string, string>>;
}

export interface SeoSitemapObservation {
  observationId: string;
  basis: SeoCheckBasis;
  fetchedAt: string;
  displayUntil: string;
  requestUrl: string;
  finalUrl: string;
  status?: number;
  redirects: SeoHttpObservation["redirects"];
  contentType?: string;
  bodyComplete: boolean;
  xmlValid: boolean | "unverified";
  entries: readonly SeoSitemapEntry[];
  totalParsed: number;
  entriesTruncated: boolean;
  cache: Readonly<Record<string, string>>;
  differences: {
    state: "comparable" | "partial" | "unverified";
    missing: readonly string[];
    unexpected: readonly string[];
    duplicates: readonly string[];
    mismatched: readonly string[];
  };
  failure?: string;
}

export interface SeoCheckReport {
  schemaVersion: "seo-check-report/1";
  reportId: string;
  basis: SeoCheckBasis;
  startedAt: string;
  finishedAt: string;
  displayUntil: string;
  execution: "completed" | "partial" | "failed" | "cancelled";
  issueCounts: Record<SeoCheckLevel, number>;
  issues: readonly SeoCheckIssue[];
  observations: readonly SeoHttpObservation[];
  sitemap?: SeoSitemapObservation;
  retention: "caller-owned";
  coverage: {
    knownTargets: InventoryCount;
    selectedTargets: number;
    checkedTargets: number;
    unverifiedTargets: number;
    requestsUsed: number;
    truncated: boolean;
    nextCursor?: string;
    omissions: readonly string[];
  };
}

export interface SeoCheckService {
  prepareInput(input?: { selection?: SeoCheckSelection; basis?: import("../pages/contracts").AdminDirectoryBasis }): Promise<SeoCheckInput>;
  checkPages(input: { pages: readonly PageKey[] }): Promise<SeoCheckReport>;
  checkSitemap(): Promise<SeoSitemapObservation>;
}
