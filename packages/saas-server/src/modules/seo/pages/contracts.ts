/** @aiPurpose Share source-neutral page facts and bounded directory projections. */
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { SeoContext, SeoResolution } from "../policy/contracts";

export interface PageKey { pathname: string; locale: Locale }
interface SourceRef { kind: "code" | "mdx" | "cms"; sourceId: string; recordId: string }
export interface CandidateRef { source: SourceRef; contentLocale: Locale }
type Publication =
  | { state: "published" | "draft" | "archived" }
  | { state: "scheduled"; scheduledAt: string };
type PageRoute =
  | { state: "served"; key: PageKey; contentLocale: Locale; rendition: "real" }
  | { state: "served"; key: PageKey; contentLocale: Locale; rendition: "fallback"; fallbackTarget: PageKey }
  | { state: "redirect"; key: PageKey; target: PageKey | string; status: 301 | 302 | 307 | 308 }
  | { state: "not-found"; key: PageKey; status: 404 | 410 }
  | { state: "unmapped" };
export interface SocialImage { url: string; alt: string; width?: number; height?: number }
export interface PageSeoOverrides {
  title?: string;
  description?: string;
  socialImage?: SocialImage;
  indexing?: "inherit" | "allow" | "deny";
  sitemap?: "inherit" | "include" | "exclude";
  canonical?: { url: string; reason: string };
}
export interface PageFacts {
  candidate: CandidateRef;
  translationGroupId: string;
  collection: string;
  kind: "static" | "article" | "docs-article" | "listing" | "tag" | "author" | "docs-group" | "search" | "application";
  publication: Publication;
  access: "public" | "authenticated" | "admin" | "preview";
  route: PageRoute;
  title: string;
  description?: string;
  image?: SocialImage;
  publishedAt?: string;
  modified?: { at: string; basis: "source-content" | "reviewed-date" | "derived-content" };
  contentPresence: "present" | "empty" | "unknown";
  pagination?: { page: number; totalPages: number };
  markdown?: { pathname: string };
  seo: PageSeoOverrides;
}
export interface SourceReadState {
  sourceId: string;
  state: "complete" | "disabled" | "failed" | "configuration-error";
  disabledReason?: "unselected";
  revision?: string;
  failureCode?: "unavailable" | "invalid-manifest" | "limit-exceeded" | "deadline-exceeded" | "configuration-conflict" | "changed-during-read";
}
export interface PageConflict {
  key: PageKey;
  candidates: readonly CandidateRef[];
  code: "route-owner-conflict" | "language-group-conflict";
}
export interface DirectoryDiagnostic {
  code: "directory.deadline_exceeded" | "directory.byte_budget_exceeded" | "directory.candidate_limit_exceeded" | "directory.invalid_facts";
  sourceId?: string;
}
export interface DirectorySnapshot {
  collectedAt: string;
  configurationRevision: string;
  contentRelease: string;
  audience: "public" | "admin";
  completeness: "complete" | "incomplete" | "conflicted";
  pages: readonly PageFacts[];
  sources: readonly SourceReadState[];
  conflicts: readonly PageConflict[];
  diagnostics: readonly DirectoryDiagnostic[];
}
export interface AdminSourceLocator { candidate: CandidateRef; editorPath?: string; repositoryPath?: string }
export type InventoryCount = { state: "known"; value: number } | { state: "unknown"; observed: number; reason: "incomplete" };
export interface InventoryQuery {
  offset: number;
  limit: number;
  search?: string;
  sourceId?: string;
  collection?: string;
  locale?: Locale;
  publication?: Publication["state"];
  indexable?: boolean;
  includeInSitemap?: boolean;
  reasonCode?: string;
  diagnosticCode?: string;
  pathPrefix?: string;
}
export interface AdminInventoryRow {
  page: PageFacts;
  seo: SeoResolution;
  locator?: AdminSourceLocator;
  conflicts: readonly PageConflict[];
}
export interface AdminDirectoryBasis { directory: DirectorySnapshot; context: SeoContext; rows: readonly AdminInventoryRow[] }
export type DirectoryBasis = Omit<DirectorySnapshot, "pages" | "conflicts" | "audience">;
export interface AdminInventoryResult {
  basis: DirectoryBasis;
  rows: readonly AdminInventoryRow[];
  total: InventoryCount;
  filteredTotal: InventoryCount;
  summary: { indexable: InventoryCount; inSitemap: InventoryCount };
  offset: number;
  limit: number;
  hasMoreObserved: boolean;
}
interface AdminPathChild {
  pathname: string;
  segment: string;
  directCount: InventoryCount;
  descendantCount: InventoryCount;
  indexableCount: InventoryCount;
  sitemapCount: InventoryCount;
}
export interface AdminPathChildrenResult {
  basis: DirectoryBasis;
  rows: readonly AdminPathChild[];
  selfCount: InventoryCount;
  unassignedCount: InventoryCount;
  totalGroups: InventoryCount;
  offset: number;
  limit: number;
  hasMoreObserved: boolean;
}

export interface PublicDirectoryBasis {
  directory: DirectorySnapshot;
  context: SeoContext;
  llmsExcludedCandidates: readonly CandidateRef[];
}

/** Public reads never authorize admin diagnostics; each admin operation checks live access. */
export interface SeoPageService {
  readAdminDirectoryBasis(): Promise<AdminDirectoryBasis>;
  readAdminInventory(input: { query: InventoryQuery }): Promise<AdminInventoryResult>;
  readAdminPathChildren(input: { parentPath: string; query: InventoryQuery }): Promise<AdminPathChildrenResult>;
  readAdminPage(input: { candidate: CandidateRef }): Promise<AdminInventoryRow | null>;
  readPublicDirectoryBasis(): Promise<PublicDirectoryBasis>;
  resolveContentPageSeo(input: { page: PageFacts; group: readonly PageFacts[] }): Promise<import("../policy/contracts").SeoResolution>;
}
