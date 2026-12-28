/** @aiPurpose Describe deterministic SEO decisions without source I/O. */
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { CandidateRef, PageKey, SocialImage } from "../pages/contracts";

export interface SeoContext {
  canonicalSiteUrl: string;
  evaluatedAt: string;
  environment: "production" | "preview" | "development";
  productionIndexingEnabled: boolean;
  enabledLocales: readonly Locale[];
  defaultLocale: Locale;
  sources: readonly { sourceId: string; enabled: boolean }[];
  conflictedKeys: readonly PageKey[];
  collections: readonly { collection: string; indexing: "allow" | "deny"; sitemap: "include" | "exclude" }[];
  defaults: { siteName: string; titleTemplate: string; title: string; description?: string; socialImage?: SocialImage; twitterCreator?: string };
}
export type PageRequestVariant =
  | { kind: "equivalent"; canonical: PageKey }
  | { kind: "distinct-results" }
  | { kind: "redirect"; target: PageKey };
export const SEO_REASON_CODES = ["environment.noindex", "source.disabled", "locale.disabled", "source.conflict", "publication.draft", "publication.scheduled", "publication.archived", "access.restricted", "route.unmapped", "route.redirect", "route.not_found", "translation.fallback", "canonical.invalid", "canonical.other", "collection.noindex", "policy.noindex", "content.empty", "query.variant", "collection.sitemap_exclude", "policy.sitemap_exclude", "kind.sitemap_exclude", "pagination.not_first", "eligible", "sitemap.included"] as const;
type SeoReasonCode = (typeof SEO_REASON_CODES)[number];
export interface SeoReason { code: SeoReasonCode; origin: "environment" | "source" | "route" | "collection" | "page" | "kind" }
export const SEO_ISSUE_CODES = ["metadata.title_missing", "metadata.description_missing", "social.image_invalid", "dates.untrusted", "markdown.alternate_invalid", "url.invalid", "route.owner_conflict", "language.group_conflict"] as const;
type SeoIssueCode = (typeof SEO_ISSUE_CODES)[number];
export interface SeoResolution {
  candidate: CandidateRef;
  key?: PageKey;
  contentLocale?: Locale;
  title: string;
  documentTitle: string;
  description?: string;
  canonical?: string;
  languages: Readonly<Record<string, string>>;
  indexable: boolean;
  includeInSitemap: boolean;
  indexReasons: readonly SeoReason[];
  sitemapReasons: readonly SeoReason[];
  robots: { index: boolean; follow: boolean };
  social: { title: string; description?: string; url?: string; image?: SocialImage };
  openGraph: { type: "website" | "article"; siteName: string; locale: string; localeAlternates: readonly string[]; publishedAt?: string; modifiedAt?: string };
  twitterCreator?: string;
  markdownAlternate?: { url: string; contentType: "text/markdown" };
  lastModified?: string;
  issues: readonly { code: SeoIssueCode; severity: "error" | "warning" }[];
}
