/** @aiPurpose Bind seo browser operations while preserving native domain and browser effects. */
import "server-only";
import type { SeoCheckService } from "@xsaas/saas-server/modules/seo/checks/index.ts";
import { implement } from "@orpc/server";
import { contentContract } from "@xsaas/saas-server/contracts/browser/content.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

const implementation = implement({ checkAdminSeoPages: contentContract.checkAdminSeoPages, checkAdminSeoSitemap: contentContract.checkAdminSeoSitemap }).$context<{ operation: OperationContext; seo: SeoCheckService; }>().use(operationMiddleware);

/** @aiPurpose Share the seo implementation with generated browser Actions. @aiUsage Supply the common trusted operation context. */
export const contentSeoRouter = implementation.router({
  checkAdminSeoPages: implementation.checkAdminSeoPages.handler(async ({ input, context }) => {
    return context.seo.checkPages(input);
  }),
  checkAdminSeoSitemap: implementation.checkAdminSeoSitemap.handler(async ({ context }) => {
    return context.seo.checkSitemap();
  }),
});
