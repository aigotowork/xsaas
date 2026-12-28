import type { GetCmsCollectionResult } from "@xsaas/saas-server/modules/cms/model/index.ts";
import "server-only";

import { cache } from "react";
import { CMS_DATA_CACHE_TTL } from "@xsaas/saas-server/runtime/policy/cache/data-cache.ts";

import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { cmsRendererBuildId } from "@xsaas/saas-server/modules/cms/rendering/cms-renderer-build-id.ts";
import {
  buildCmsHtmlArtifacts,
  keepRendererBuildIdInCacheKey,
  type CmsHtmlArtifacts,
} from "@xsaas/saas-server/modules/cms/rendering/cms-entry-artifacts.ts";
import { getCmsEntryBySlug } from "./entry";

import { CACHE_TAGS, setCacheScope } from "@xsaas/saas-cloudflare/runtime/cache.ts";
import { absoluteLocalizedUrl } from "@xsaas/i18n/absolute-localized-url.ts";
import { DEFAULT_LOCALE, isKnownLocale, type Locale } from "@xsaas/app/config/i18n/config.ts";
import type { CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";

// The author and tag lines belong to the frame, so the copy button must load the same relations as
// `GET <path>.md`. Without them the two surfaces would hand the reader different documents.
const MARKDOWN_FRAME_RELATIONS = { createdByUser: true, tags: true } as const;

interface GetCachedDocsEntryArtifactsParams {
  collectionSlug: CollectionsUnion;
  locale: Locale;
  slug: string;
  /** Unlocalized page path of the entry, which becomes the `Source:` line. */
  sourcePathname: string;
}

interface DocsEntryArtifacts extends CmsHtmlArtifacts {
  markdown: string;
}

export async function buildDocsEntryArtifacts({
  entry,
  sourceUrl,
}: {
  entry: GetCmsCollectionResult;
  sourceUrl: string;
}): Promise<DocsEntryArtifacts> {
  const [{ buildCmsEntryMarkdown }, htmlArtifacts] = await Promise.all([
    import("@xsaas/saas-server/modules/cms/rendering/build-cms-entry-markdown-response.ts"),
    buildCmsHtmlArtifacts({ content: entry.content }),
  ]);

  return {
    ...htmlArtifacts,
    markdown: buildCmsEntryMarkdown({ entry, sourceUrl }),
  };
}

export function getCachedDocsEntryArtifacts({
  collectionSlug,
  locale,
  slug,
  sourcePathname,
}: GetCachedDocsEntryArtifactsParams) {
  return loadDocsEntryArtifactsOnce(
    collectionSlug,
    locale,
    slug,
    sourcePathname,
    cmsRendererBuildId(),
  );
}

async function loadCachedDocsEntryArtifacts({
  collectionSlug,
  locale,
  slug,
  sourcePathname,
  rendererBuildId,
}: GetCachedDocsEntryArtifactsParams & { rendererBuildId: string }): Promise<DocsEntryArtifacts | null> {
  "use cache: remote";
  keepRendererBuildIdInCacheKey(rendererBuildId);
  setCacheScope({
    tags: [
      CACHE_TAGS.cmsEntry({ collectionSlug, slug }),
    ],
    ttl: CMS_DATA_CACHE_TTL,
  });

  // Fetch the locale-specific row so the table of contents matches the body
  // content; without this the TOC always falls back to the default-locale entry.
  const entry = await getCmsEntryBySlug({
    collectionSlug,
    includeRelations: MARKDOWN_FRAME_RELATIONS,
    slug,
    locale,
    status: CMS_ENTRY_STATUS.PUBLISHED,
  });

  if (!entry) {
    return null;
  }

  return buildDocsEntryArtifacts({
    entry,
    sourceUrl: absoluteLocalizedUrl({
      pathname: sourcePathname,
      locale: isKnownLocale(entry.locale) ? entry.locale : DEFAULT_LOCALE,
    }),
  });
}

// Vinext runs no in-request dedupe for `"use cache"`, and React `cache` keys on argument identity,
// so the primitives are spread here and the object is rebuilt inside — the remote cache key stays
// the object it always was. Declared last: the transform makes the wrapped function a `const`.
const loadDocsEntryArtifactsOnce = cache((
  collectionSlug: CollectionsUnion,
  locale: Locale,
  slug: string,
  sourcePathname: string,
  rendererBuildId: string,
) => loadCachedDocsEntryArtifacts({ collectionSlug, locale, slug, sourcePathname, rendererBuildId }));
