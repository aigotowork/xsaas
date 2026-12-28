/** @aiPurpose Expose source-neutral content reading, facts and explicit adapters. */
export { createContentService } from "./service";
export { createCmsContentSource } from "./sources/cms";
export { readCodePageFacts } from "./sources/code";
export type { ContentAuthor, ContentTag, ContentBudget, ContentDiscovery, ContentSummary, ContentHeading, ContentRead, ContentPageFactsResult, ContentCollection, ContentCollectionResult, ContentPathResult, ContentSourceConfig, ContentConfig, ContentInventory, ContentService, CmsContentEntry, CmsContentNavigationItem, CmsContentBasis } from "./contracts";
export type { ContentSourceReader, ContentCmsGateway, ContentFiles, ContentPageFactContributors, ContentDependencies } from "./ports";
export type { FileContentEntry, FileContentManifest, FileContentText, FileContentDiagnostic, FileContentRouteCapabilities } from "./file-types";
