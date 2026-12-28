/** @aiPurpose Bind tags browser operations while preserving native domain and browser effects. */
import "server-only";
import type { CmsService } from "@xsaas/saas-server/modules/cms/index.ts";
import { implement } from "@orpc/server";
import { cmsContract } from "@xsaas/saas-server/contracts/browser/cms.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { assertCmsEnabled } from "@xsaas/saas-server/modules/cms/index.ts";

import { withCmsCachePurgeReport } from "@xsaas/saas-server/modules/cms/cache/cms-cache-purge-report.ts";

const implementation = implement({ listCmsTags: cmsContract.listCmsTags, createCmsTag: cmsContract.createCmsTag, updateCmsTag: cmsContract.updateCmsTag, deleteCmsTag: cmsContract.deleteCmsTag, createTagTranslation: cmsContract.createTagTranslation }).$context<{ operation: OperationContext; cms: CmsService; actorId: string; }>().use(operationMiddleware);

/** @aiPurpose Share the tags implementation with generated browser Actions. @aiUsage Supply the common trusted operation context. */
export const cmsTagsRouter = implementation.router({
  listCmsTags: implementation.listCmsTags.handler(async ({ context }) => {
    assertCmsEnabled();
    const tags = await context.cms.tags.getFreshCmsTags();
    return tags;
  }),
  createCmsTag: implementation.createCmsTag.handler(({ input, context }) => withCmsCachePurgeReport(async () => {
    assertCmsEnabled();

    const newTag = await context.cms.tags.createCmsTag({
      name: input.name,
      slug: input.slug,
      description: input.description,
      color: input.color,
      createdBy: context.actorId,
    });

    return newTag;
  })),
  updateCmsTag: implementation.updateCmsTag.handler(({ input, context }) => withCmsCachePurgeReport(async () => {
    assertCmsEnabled();

    const updatedTag = await context.cms.tags.updateCmsTag({
      id: input.id,
      name: input.name,
      slug: input.slug,
      description: input.description,
      color: input.color,
    });

    if (!updatedTag) {
      throw new ActionError("NOT_FOUND", { key: "Client.Admin.Cms.tagNotFound" });
    }

    return updatedTag;
  })),
  deleteCmsTag: implementation.deleteCmsTag.handler(({ input, context }) => withCmsCachePurgeReport(async () => {
    assertCmsEnabled();

    await context.cms.tags.deleteCmsTag(input.id);

    return { success: true };
  })),
  createTagTranslation: implementation.createTagTranslation.handler(({ input, context }) => withCmsCachePurgeReport(async () => {
    assertCmsEnabled();

    const newTag = await context.cms.tags.createCmsTagTranslation({
      slug: input.slug,
      sourceLocale: input.sourceLocale,
      targetLocale: input.targetLocale,
      createdBy: context.actorId,
      autoTranslate: input.autoTranslate,
    });

    return newTag;
  })),
});
