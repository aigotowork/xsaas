import type { GetCmsCollectionResult } from "@xsaas/saas-server/modules/cms/model/index.ts";
import "server-only";

import { cache } from "react";
import { CMS_DATA_CACHE_TTL } from "@xsaas/saas-server/runtime/policy/cache/data-cache.ts";

import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { BLOG_COLLECTION_SLUG } from "@xsaas/saas-server/modules/content/blog-routing.ts";
import {
  buildCmsHtmlArtifacts,
  keepRendererBuildIdInCacheKey,
  type CmsHtmlArtifacts,
} from "@xsaas/saas-server/modules/cms/rendering/cms-entry-artifacts.ts";
import { cmsRendererBuildId } from "@xsaas/saas-server/modules/cms/rendering/cms-renderer-build-id.ts";
import { getCmsEntryBySlug } from "./entry";

import { generateMetaDescription } from "@xsaas/saas-server/modules/cms/rendering/extract-text-from-content.ts";
import { blogEntryCacheTags } from "@xsaas/saas-server/modules/cms/cache/cms-section-cache-tags.ts";
import { setCacheScope } from "@xsaas/saas-cloudflare/runtime/cache.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";

// The blog post page and its metadata read exactly these fields. The TipTap `content`
// and `fields` JSON stay out, so the cached HTML entry does not carry the body twice.
export interface BlogEntryArtifacts extends CmsHtmlArtifacts, Pick<
  GetCmsCollectionResult,
  | "createdAt"
  | "createdByUser"
  | "featuredImage"
  | "featuredImageUrl"
  | "locale"
  | "publishedAt"
  | "slug"
  | "tags"
  | "title"
  | "updatedAt"
> {
  description: string;
}

export async function buildBlogEntryArtifacts({
  entry,
}: {
  entry: GetCmsCollectionResult;
}): Promise<BlogEntryArtifacts> {
  const content = entry.content;

  return {
    ...(await buildCmsHtmlArtifacts({ content })),
    createdAt: entry.createdAt,
    createdByUser: entry.createdByUser,
    description: entry.seoDescription || generateMetaDescription(content),
    featuredImage: entry.featuredImage,
    featuredImageUrl: entry.featuredImageUrl,
    locale: entry.locale,
    publishedAt: entry.publishedAt,
    slug: entry.slug,
    tags: entry.tags,
    title: entry.title,
    updatedAt: entry.updatedAt,
  };
}

export function getCachedBlogEntryArtifacts({
  locale,
  slug,
}: {
  locale: Locale;
  slug: string;
}) {
  return loadBlogEntryArtifactsOnce(locale, slug, cmsRendererBuildId());
}

async function loadCachedBlogEntryArtifacts({
  locale,
  slug,
  rendererBuildId,
}: {
  locale: Locale;
  slug: string;
  rendererBuildId: string;
}): Promise<BlogEntryArtifacts | null> {
  "use cache: remote";
  keepRendererBuildIdInCacheKey(rendererBuildId);
  setCacheScope({
    tags: blogEntryCacheTags(slug),
    ttl: CMS_DATA_CACHE_TTL,
  });

  const entry = await getCmsEntryBySlug({
    collectionSlug: BLOG_COLLECTION_SLUG,
    slug,
    locale,
    status: CMS_ENTRY_STATUS.PUBLISHED,
    includeRelations: { tags: true, createdByUser: true },
  });

  if (!entry) {
    return null;
  }

  return buildBlogEntryArtifacts({ entry });
}

// Vinext runs no in-request dedupe for `"use cache"`, and React `cache` keys on argument identity,
// so the primitives are spread here and the object is rebuilt inside — the remote cache key stays
// the object it always was. Declared last: the transform makes the wrapped function a `const`.
const loadBlogEntryArtifactsOnce = cache((
  locale: Locale,
  slug: string,
  rendererBuildId: string,
) => loadCachedBlogEntryArtifacts({ locale, slug, rendererBuildId }));
