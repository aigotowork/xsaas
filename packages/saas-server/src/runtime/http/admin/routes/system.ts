/** @aiPurpose Bind maintenance operations to explicit system capabilities. */
import "server-only";
import { implement } from "@orpc/server";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { adminCmsSystemContract, adminSystemContract } from "@xsaas/saas-server/contracts/admin/system.ts";
import type { AdminSystemActions } from "@xsaas/saas-server/modules/administration/system-actions/index.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { adminEdgeHtmlPurgeResultSchema, adminPurgeCountResultSchema, adminSystemActionResultSchema } from "@xsaas/saas-server/modules/api/schemas/admin.schema.ts";
// The maintenance surface of the admin panel's system panel. Every handler calls one service
// function from `src/lib/admin/system-actions.ts`, the same code path the server action uses.
type SystemActionResponse = z.output<typeof adminSystemActionResultSchema>;
const adminCmsSystemImplementation = implement(adminCmsSystemContract).$context<AdminSystemContext>().use(operationMiddleware);
const adminSystemImplementation = implement(adminSystemContract).$context<AdminSystemContext>().use(operationMiddleware);
/** @aiPurpose Bind CMS maintenance to its native capability. @aiUsage Mount with a guarded request-scoped context. */
export const adminCmsSystemRouter = adminCmsSystemImplementation.router({
  adminRebuildSearchIndex: adminCmsSystemImplementation.adminRebuildSearchIndex.handler(async ({ input: request, context }) => {
    const { collection } = request.body;
    const result = await context.systemActions.rebuildSearchIndexes(collection);
    return { message: result.message } satisfies SystemActionResponse;
  }),
  adminClearSearchCache: adminCmsSystemImplementation.adminClearSearchCache.handler(async ({ input: request, context }) => {
    const { collection } = request.body;
    const result = await context.systemActions.clearSearchCache(collection);
    return { message: result.message } satisfies SystemActionResponse;
  }),
  adminClearCmsCache: adminCmsSystemImplementation.adminClearCmsCache.handler(async ({ context }) => {
    const result = await context.systemActions.clearCmsCache();
    return { message: result.message } satisfies SystemActionResponse;
  })
});
/** @aiPurpose Bind cache maintenance to its native capability. @aiUsage Mount with a guarded request-scoped context. */
export const adminSystemRouter = adminSystemImplementation.router({
  adminPurgeKvPageCache: adminSystemImplementation.adminPurgeKvPageCache.handler(async ({ context }) => {
    const result = await context.systemActions.purgeKvPageCaches();
    return {
      message: result.message,
      deletedKeyCount: result.deletedKeyCount,
    } satisfies z.output<typeof adminPurgeCountResultSchema>;
  }),
  adminPurgeCdnCache: adminSystemImplementation.adminPurgeCdnCache.handler(async ({ context }) => {
    const result = await context.systemActions.purgeWorkersCdnCache();
    return { message: result.message } satisfies SystemActionResponse;
  }),
  adminPurgeEdgeHtmlCache: adminSystemImplementation.adminPurgeEdgeHtmlCache.handler(async ({ context }) => {
    const result = await context.systemActions.purgeEdgeHtmlCache();
    return {
      message: result.message,
      deletedKeyCount: result.deletedKeyCount,
      zonePurge: result.zonePurge,
    } satisfies z.output<typeof adminEdgeHtmlPurgeResultSchema>;
  }),
  adminPurgeCloudflareCdnCache: adminSystemImplementation.adminPurgeCloudflareCdnCache.handler(async ({ context }) => {
    const result = await context.systemActions.purgeCloudflareCdnCache();
    return { message: result.message } satisfies SystemActionResponse;
  })
});
interface AdminSystemContext {
  operation: OperationContext;
  systemActions: AdminSystemActions;
}
