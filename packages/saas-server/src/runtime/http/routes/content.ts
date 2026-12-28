/** @aiPurpose Bind public documentation search while preserving absolute links and edge cache invalidation. */
import "server-only";

import { implement } from "@orpc/server";

import { SITE_URL } from "@xsaas/app/config/constants.ts";
import { DOCS_SEARCH_CACHE_CONTROL } from "@xsaas/saas-server/runtime/policy/cache/cache-control.ts";
import { CACHE_TAGS, formatCacheTagHeader } from "@xsaas/saas-server/runtime/policy/cache/cache-tags.ts";
import { contentContract } from "@xsaas/saas-server/contracts/public/content.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { DOCS_SLUG } from "@xsaas/saas-server/modules/cms/navigation/index.ts";
import type { DocsReader, DocsSearchResult } from "@xsaas/saas-server/modules/content/docs/index.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { docsSearchResponseSchema } from "@xsaas/saas-server/modules/api/schemas/content.schema.ts";

const DOCS_SEARCH_CACHE_TAGS = [CACHE_TAGS.cmsSearchCollection(DOCS_SLUG)];
const implementation = implement(contentContract).$context<PublicContentContext>().use(operationMiddleware);

/** @aiPurpose Expose the public documentation search procedure. @aiUsage Supply the common operation context with response-header support at the HTTP boundary. */
export const publicContentRouter = implementation.router({
  searchPublicDocs: implementation.searchPublicDocs.handler(async ({ input, context }) => {
    const results = await context.docs.search({
      query: input.query.q,
      limit: input.query.limit,
      locale: input.query.locale,
    });
    const response = { results: results.map(toPublicDocsSearchResult) };
    await context.operation.applyResponseHeaders?.(new Headers({
      "cache-control": DOCS_SEARCH_CACHE_CONTROL,
      "cache-tag": formatCacheTagHeader(DOCS_SEARCH_CACHE_TAGS),
    }));
    return response;
  }),
});

interface PublicContentContext {
  operation: OperationContext;
  docs: Pick<DocsReader, "search">;
}

function toPublicDocsSearchResult(result: DocsSearchResult): z.output<typeof docsSearchResponseSchema>["results"][number] {
  return { ...result, resolvedPath: new URL(result.resolvedPath, SITE_URL).toString() };
}
