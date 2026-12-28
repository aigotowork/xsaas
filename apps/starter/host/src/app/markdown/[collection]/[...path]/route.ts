/** @aiPurpose Serve complete public Markdown with native content resolution and rate-limit/cache semantics. */
import "server-only";
import { createApplicationContentService } from "@xsaas/saas-server/composition/content/index.ts";
import { CMS_MARKDOWN_CACHE_CONTROL } from "@xsaas/saas-server/runtime/policy/cache/cache-control.ts";
import { formatCacheTagHeader } from "@xsaas/saas-server/runtime/policy/cache/cache-tags.ts";
import { DEFAULT_LOCALE, isEnabledLocale, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { buildMarkdownPagePath, markdownDownloadDisposition, buildMarkdownDocument } from "@xsaas/saas-server/modules/content/representations/index.ts";

import type { ContentCollection, ContentPathResult, ContentRead } from "@xsaas/saas-server/modules/content/index.ts";
import type { PageFacts } from "@xsaas/saas-server/modules/seo/pages/index.ts";


import { actionErrorToProblem, toProblemResponse } from "@xsaas/saas-server/runtime/operation/errors.ts";
import { applyRateLimitHeaders } from "@xsaas/saas-server/runtime/operation/rate-limit-headers.ts";
import { CACHE_TAGS } from "@xsaas/saas-cloudflare/runtime/cache.ts";
import { absoluteLocalizedUrl } from "@xsaas/saas-vinext/utils/i18n-urls.ts";
import { consumeRateLimit, RATE_LIMITS, RateLimitError } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";

export async function GET(request: Request, { params }: { params: Promise<{ collection: string; path: string[] }> }) {
  try {
    const quota = await consumeRateLimit(RATE_LIMITS.CMS_MARKDOWN_API);
    const response = await serveContentMarkdown({ request, ...(await params) });
    applyRateLimitHeaders({ headers: response.headers, quota });
    return response;
  } catch (error) {
    if (error instanceof RateLimitError) {
      return toProblemResponse(actionErrorToProblem({ error, request }));
    }
    throw error;
  }
}

async function serveContentMarkdown({ request, collection, path }: { request: Request; collection: string; path: string[] }): Promise<Response> {
  if (collection !== "blog" && collection !== "docs") {
    return unavailableResponse({ status: 404, code: "CONTENT_NOT_FOUND" });
  }
  const url = new URL(request.url);
  const requestedLocale = url.searchParams.get("locale") ?? DEFAULT_LOCALE;
  if (!isEnabledLocale(requestedLocale)) {
    return unavailableResponse({ status: 404, code: "CONTENT_NOT_FOUND" });
  }
  const pathname = `/${collection}/${path.join("/")}`;
  const result = await resolveMarkdownContent({ collection, pathname, locale: requestedLocale, download: url.searchParams.has("download") });
  if (result instanceof Response) {
    return result;
  }
  if (result.kind === "failure" || result.kind === "conflict") {
    return unavailableResponse({ status: 503, code: "CONTENT_UNAVAILABLE" });
  }
  if (result.kind !== "found") {
    return unavailableResponse({ status: 404, code: "CONTENT_NOT_FOUND" });
  }
  return markdownContentResponse({ content: result.value, collection, pathname, locale: requestedLocale, download: url.searchParams.has("download") });
}

function markdownContentResponse({ content, collection, pathname, locale, download }: {
  content: ContentRead; collection: ContentCollection; pathname: string; locale: Locale; download: boolean;
}): Response {
  if (content.facts.route.state === "redirect") {
    const route = content.facts.route;
    return markdownRedirect({ pathname: typeof route.target === "string" ? route.target : route.target.pathname,
      locale, status: route.status, download });
  }
  if (content.discovery.markdown !== "complete" || content.markdown === undefined) {
    return unavailableResponse({ status: 406, code: "MARKDOWN_UNAVAILABLE" });
  }
  const body = buildMarkdownDocument({
    body: content.markdown,
    title: content.facts.title,
    description: content.facts.description,
    sourceUrl: absoluteLocalizedUrl({ pathname, locale }),
    metadataLines: markdownMetadata(content),
  });
  const headers = new Headers({ "content-type": "text/markdown; charset=utf-8", "cache-control": CMS_MARKDOWN_CACHE_CONTROL });
  if (content.facts.candidate.source.kind === "cms") {
    headers.set("cache-tag", formatCacheTagHeader([
      CACHE_TAGS.cmsCollection(collection),
      ...(collection === "docs" ? [CACHE_TAGS.cmsNavigation("docs")] : []),
    ]));
  }
  if (download) {
    headers.set("content-disposition", markdownDownloadDisposition({ subject: pathname }));
  }
  return new Response(body, { headers });
}

async function resolveMarkdownContent({ collection, pathname, locale, download }: { collection: ContentCollection; pathname: string; locale: Locale; download: boolean }): Promise<ContentPathResult | Response> {
  if (collection === "blog") {
    return createApplicationContentService().readByPath({ collection, pathname, locale });
  }
  const { createApplicationDocsReader } = await import("@xsaas/saas-server/composition/content/index.ts");
  const docs = await createApplicationDocsReader().resolveRoute({ pathname, locale });
  if (docs.kind === "redirect") {
    return markdownRedirect({ pathname: docs.pathname, locale, status: docs.status, download });
  }
  if (docs.kind === "failure") {
    return unavailableResponse({ status: 503, code: "CONTENT_UNAVAILABLE" });
  }
  return docs.kind === "page" ? { kind: "found", value: docs.value } : { kind: "not-found" };
}

function markdownMetadata(content: ContentRead): string[] {
  return [
      ...(content.facts.publishedAt ? [`Published: ${content.facts.publishedAt}`] : []),
      ...(content.facts.modified ? [`Updated: ${content.facts.modified.at}`] : []),
      ...(content.article?.authors.length ? [`Author: ${content.article.authors.map((author) => author.name).join(", ")}`] : []),
    ];
}

function markdownRedirect({ pathname, locale, status, download }: {
  pathname: string; locale: typeof DEFAULT_LOCALE; status: Extract<PageFacts["route"], { state: "redirect" }>["status"]; download: boolean;
}): Response {
  return new Response(null, { status, headers: {
    location: buildMarkdownPagePath({ pathname: localizedPathname({ pathname, locale }), download }), "cache-control": "no-store",
  } });
}

function unavailableResponse({ status, code }: { status: number; code: string }): Response {
  return Response.json({ error: code }, { status, headers: { "cache-control": "no-store" } });
}
