/** @aiPurpose Render Docs cards from the same source-neutral route facts as the page. */
import "server-only";

import type { ImageResponse } from "next/og";
import { CACHE_TAGS } from "@xsaas/saas-server/runtime/policy/cache/cache-tags.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { DOCS_NAVIGATION_CACHE_TAGS } from "@xsaas/saas-server/modules/cms/cache/index.ts";
import { DOCS_BASE_PATH, DOCS_SLUG } from "@xsaas/saas-server/modules/cms/navigation/index.ts";
import type { DocsReader } from "@xsaas/saas-server/modules/content/docs/index.ts";
import type { SeoPageService } from "@xsaas/saas-server/modules/seo/pages/index.ts";
import { isValidPagePathname } from "@xsaas/saas-server/modules/seo/identity/index.ts";
import { renderOgImageWithLocalizedEyebrow, renderTranslatedOgImage } from "./translated-og-image";

// Missing cards need the same purge handles: a later publish can resolve the same URL.
const DOCS_OG_CACHE_TAGS = [...DOCS_NAVIGATION_CACHE_TAGS, CACHE_TAGS.cmsCollection(DOCS_SLUG)];

export async function renderDocsOgImage({ locale, slugParts, docs, seo }: { locale: Locale; slugParts?: string[]; docs: Pick<DocsReader, "resolveRoute">; seo: Pick<SeoPageService, "resolveContentPageSeo"> }): Promise<ImageResponse> {
  const pathname = slugParts?.length ? `${DOCS_BASE_PATH}/${slugParts.join("/")}` : DOCS_BASE_PATH;
  const card = isValidPagePathname(pathname) ? await readDocsCard({ pathname, locale, docs, seo }) : null;
  if (card) {
    return renderOgImageWithLocalizedEyebrow({ ...card, eyebrow: "docs", cacheTags: DOCS_OG_CACHE_TAGS });
  }
  return renderTranslatedOgImage({ locale, namespace: "Client.Docs.meta", eyebrow: "docs", cacheTags: DOCS_OG_CACHE_TAGS });
}

async function readDocsCard({ pathname, locale, docs, seo: pages }: { pathname: string; locale: Locale; docs: Pick<DocsReader, "resolveRoute">; seo: Pick<SeoPageService, "resolveContentPageSeo"> }) {
  try {
    const result = await docs.resolveRoute({ pathname, locale });
    if (result.kind !== "page" || result.value.facts.publication.state !== "published" || result.value.facts.access !== "public") {
      return null;
    }
    const seo = await pages.resolveContentPageSeo({ page: result.value.facts, group: result.value.group });
    return { locale: seo.contentLocale ?? result.value.facts.candidate.contentLocale, title: seo.social.title, description: seo.social.description };
  } catch {
    return null;
  }
}
