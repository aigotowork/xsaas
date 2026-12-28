/** @aiPurpose Bind versions browser operations while preserving native domain and browser effects. */
import "server-only";
import type { CmsService } from "@xsaas/saas-server/modules/cms/index.ts";
import { implement } from "@orpc/server";
import { cmsContract } from "@xsaas/saas-server/contracts/browser/cms.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { assertCmsEnabled } from "@xsaas/saas-server/modules/cms/index.ts";
import { withCmsCachePurgeReport } from "@xsaas/saas-server/modules/cms/cache/cms-cache-purge-report.ts";

const implementation = implement({ getCmsEntryVersions: cmsContract.getCmsEntryVersions, getCmsEntryVersionCount: cmsContract.getCmsEntryVersionCount, revertCmsEntryVersion: cmsContract.revertCmsEntryVersion, deleteCmsEntryVersion: cmsContract.deleteCmsEntryVersion }).$context<{ operation: OperationContext; cms: CmsService; }>().use(operationMiddleware);

/** @aiPurpose Share the versions implementation with generated browser Actions. @aiUsage Supply the common trusted operation context. */
export const cmsVersionsRouter = implementation.router({
  getCmsEntryVersions: implementation.getCmsEntryVersions.handler(async ({ input, context }) => {
    assertCmsEnabled();

    const versions = await context.cms.entries.getCmsEntryVersions(input.entryId);
    return versions;
  }),
  getCmsEntryVersionCount: implementation.getCmsEntryVersionCount.handler(async ({ input, context }) => {
    assertCmsEnabled();

    const versionCount = await context.cms.entries.getCmsEntryVersionCount(input.entryId);
    return versionCount;
  }),
  revertCmsEntryVersion: implementation.revertCmsEntryVersion.handler(({ input, context }) => withCmsCachePurgeReport(async () => {
    assertCmsEnabled();

    const updatedEntry = await context.cms.entries.revertCmsEntryToVersion({
      entryId: input.entryId,
      versionId: input.versionId,
    });

    return updatedEntry;
  })),
  deleteCmsEntryVersion: implementation.deleteCmsEntryVersion.handler(async ({ input, context }) => {
    assertCmsEnabled();

    await context.cms.entries.deleteCmsEntryVersion({
      entryId: input.entryId,
      versionId: input.versionId,
    });
    return { success: true };
  }),
});
