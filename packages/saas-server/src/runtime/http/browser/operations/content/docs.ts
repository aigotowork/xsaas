/** @aiPurpose Bind docs browser operations while preserving native domain and browser effects. */
import "server-only";
import type { DocsReader } from "@xsaas/saas-server/modules/content/docs/index.ts";
import { implement } from "@orpc/server";
import { contentContract } from "@xsaas/saas-server/contracts/browser/content.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

const implementation = implement({ searchDocs: contentContract.searchDocs }).$context<{ operation: OperationContext; docs: DocsReader; }>().use(operationMiddleware);

/** @aiPurpose Share the docs implementation with generated browser Actions. @aiUsage Supply the common trusted operation context. */
export const contentDocsRouter = implementation.router({
  searchDocs: implementation.searchDocs.handler(async ({ input, context }) => {
    const results = await context.docs.search({
      query: input.q,
      limit: input.limit,
      locale: input.locale,
    });

    return { results };
  }),
});
