import type { AdminSourceLocator, CandidateRef, DirectoryDiagnostic, PageFacts, SourceReadState } from "@xsaas/saas-server/modules/seo/pages/contracts.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";

export interface ContentAuthor {
  id: string;
  name: string;
  routeParam: string;
  avatar?: string;
}

export interface ContentTag {
  id: string;
  slug: string;
  label: string;
  description?: string;
}

export interface ContentDiscovery {
  markdown: "complete" | "unsupported" | "disabled";
  search: "body" | "summary" | "disabled";
  llms: "include" | "exclude";
}

export interface ContentSummary {
  facts: PageFacts;
  article?: { authors: readonly ContentAuthor[]; tags: readonly ContentTag[] };
  discovery: ContentDiscovery;
}

export interface ContentHeading {
  id: string;
  level: number;
  text: string;
}

export interface ContentRead extends ContentSummary {
  group: readonly PageFacts[];
  body: { format: "html"; html: string } | { format: "mdx"; token: string } | null;
  headings: readonly ContentHeading[];
  markdown?: string;
}

interface ContentSourceFailure {
  kind: "failure";
  source: SourceReadState & { state: "failed" | "configuration-error" };
}

export interface ContentPageFactsResult {
  pages: readonly PageFacts[];
  sources: readonly SourceReadState[];
  locators: readonly AdminSourceLocator[];
  configurationRevision: string;
  contentRelease: string;
  diagnostics: readonly DirectoryDiagnostic[];
  llmsExcludedCandidates?: readonly CandidateRef[];
}

export type ContentCollection = "blog" | "docs";
export type ContentCollectionResult =
  | { kind: "ready"; items: readonly ContentSummary[]; sources: readonly SourceReadState[] }
  | { kind: "disabled" }
  | ContentSourceFailure;
export type ContentPathResult =
  | { kind: "found"; value: ContentRead }
  | { kind: "not-found" | "disabled" | "conflict" }
  | ContentSourceFailure;

export interface ContentSourceConfig {
  id: string;
  kind: "cms" | "mdx";
  root?: string;
  mount?: string;
  slugPrefix?: string;
}

interface ContentCollectionConfig {
  enabled: boolean;
  indexing: "allow" | "deny";
  sitemap: "include" | "exclude";
  sources: readonly ContentSourceConfig[];
  navigation?: string;
}

export interface ContentConfig {
  collections: { blog: ContentCollectionConfig; docs: ContentCollectionConfig };
}

/** One bounded source read. Never serialize this server-owned basis to a client. */
export interface ContentInventory {
  items: ContentSummary[];
  extraPages: PageFacts[];
  sources: SourceReadState[];
  locators: AdminSourceLocator[];
  diagnostics: DirectoryDiagnostic[];
  configurationRevision: string;
  contentRelease: string;
  budget: ContentBudget;
  cms: Map<string, CmsContentBasis>;
}

/** Each admin list authorizes live access; public reads preserve disabled/empty/failure distinctions. */
export interface ContentService {
  listCollection(input: { collection: ContentCollection; locale: Locale; audience?: "public" | "admin" }): Promise<ContentCollectionResult>;
  readByPath(input: { collection: ContentCollection; pathname: string; locale: Locale; basis?: ContentInventory }): Promise<ContentPathResult>;
  readCollectionBasis(input: { collection: ContentCollection }): Promise<ContentInventory>;
  collectPageFacts(input: { audience: "public" | "admin"; deadlineAt: number }): Promise<ContentPageFactsResult>;
}

/** Fields required for public projection; keep the raw server basis off client boundaries. */
export interface CmsContentEntry {
  id: string;
  slug: string;
  locale: string;
  status: "draft" | "published" | "archived" | "scheduled";
  title: string;
  seoDescription: string | null;
  publishedAt: Date | null;
  featuredImageUrl?: string | null;
  featuredImage?: { alt: string | null } | null;
  createdByUser?: { id: string; firstName: string | null; lastName: string | null; avatar: string | null };
  tags?: { tag: { id: string; slug: string; name: string; description: string | null } }[];
}

export interface CmsContentNavigationItem {
  id: string;
  parentId: string | null;
  entryId: string | null;
  slugSegment: string | null;
  title: string;
  titleTranslations: Partial<Record<Locale, string>> | null;
  resolvedPath: string | null;
  nodeType: "page" | "group";
  sortOrder: number;
  createdAt: Date;
  icon: string | null;
  iconColor: string | null;
  iconBody: { markup: string } | null;
}

export interface CmsContentBasis {
  entries: readonly CmsContentEntry[];
  navigation: readonly CmsContentNavigationItem[];
}

export interface ContentBudget {
  deadlineAt: number;
  now(): number;
  bytes: number;
  candidates: number;
  diagnostic?: DirectoryDiagnostic["code"];
}

