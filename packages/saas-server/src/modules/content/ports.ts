import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { PageFacts, SourceReadState } from "@xsaas/saas-server/modules/seo/pages/contracts.ts";
import type { ContentBudget, CmsContentBasis, CmsContentEntry, CmsContentNavigationItem, ContentCollection, ContentConfig, ContentRead, ContentSourceConfig, ContentSummary } from "./contracts";
import type { FileContentDiagnostic, FileContentManifest, FileContentText } from "./file-types";
import type { DocsSearchResult } from "./docs/contracts";

export interface ContentSourceReader {
  collect(input: { collection: ContentCollection; source: ContentSourceConfig; audience: "public" | "admin"; budget: ContentBudget }): Promise<{
    items: ContentSummary[]; groups: PageFacts[]; state: SourceReadState; basis?: CmsContentBasis;
  }>;
  read(input: { summary: ContentSummary; collection: ContentCollection }): Promise<ContentRead | null>;
}

/** Stable ID keyset reads; implementations exclude body/fields and keep a request-local D1 session. */
export interface ContentCmsGateway {
  listEntries(input: { collection: ContentCollection; afterId?: string; limit: number }): Promise<CmsContentEntry[]>;
  listNavigation(input: { afterId?: string; limit: number }): Promise<CmsContentNavigationItem[]>;
  listTagLabels(input: { afterId?: string; limit: number }): Promise<{ id: string; locale: string; slug: string; name: string; description: string | null }[]>;
  readPublishedBody(input: { id: string; collection: ContentCollection; locale: Locale }): Promise<{ html: string; headings: ContentRead["headings"]; markdown: string } | null>;
  findDocsRedirect(input: { pathname: string }): Promise<{ toPath: string; statusCode: number } | null>;
  searchDocs(input: { query: string; limit: number; locale: Locale }): Promise<DocsSearchResult[]>;
}

export interface ContentFiles {
  manifest: FileContentManifest;
  readDiagnostics(): Promise<readonly FileContentDiagnostic[]>;
  readText(input: { token: string; locale: Locale }): Promise<FileContentText | null>;
}

/** Selected page families contribute facts without making file readers import their implementations. */
export interface ContentPageFactContributors {
  collectCodePageFacts?(): Promise<readonly PageFacts[]>;
  collectBlogPageFacts?(input: { items: readonly ContentSummary[]; locale: Locale; maxPages?: number }): Promise<readonly PageFacts[]>;
}

export interface ContentDependencies {
  config: ContentConfig;
  cmsEnabled: boolean;
  cms: ContentSourceReader;
  files: ContentFiles;
  pageFacts?: ContentPageFactContributors;
  requireAdmin(): Promise<unknown>;
  now(): number;
}
