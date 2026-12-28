/** @aiPurpose Bind CMS media operations to the supplied native media capability. */
import "server-only";
import { implement } from "@orpc/server";
import { cmsContract } from "@xsaas/saas-server/contracts/browser/cms.ts";
import type { CmsService } from "@xsaas/saas-server/modules/cms/index.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { withCmsCachePurgeReport } from "@xsaas/saas-server/modules/cms/cache/cms-cache-purge-report.ts";

const implementation = implement({ listCmsMedia: cmsContract.listCmsMedia, getCmsMediaDetails: cmsContract.getCmsMediaDetails, updateCmsMedia: cmsContract.updateCmsMedia, getCmsMediaByBucketKey: cmsContract.getCmsMediaByBucketKey, deleteCmsMedia: cmsContract.deleteCmsMedia }).$context<{ operation: OperationContext; cms: CmsService }>().use(operationMiddleware);

export const cmsMediaRouter = implementation.router({
  listCmsMedia: implementation.listCmsMedia.handler(({ input, context }) => context.cms.media.listCmsMedia(input)),
  getCmsMediaDetails: implementation.getCmsMediaDetails.handler(({ input, context }) => context.cms.media.getCmsMediaDetails(input)),
  updateCmsMedia: implementation.updateCmsMedia.handler(({ input, context }) => withCmsCachePurgeReport(() => context.cms.media.updateCmsMedia(input))),
  getCmsMediaByBucketKey: implementation.getCmsMediaByBucketKey.handler(({ input, context }) => context.cms.media.getCmsMediaByBucketKey(input)),
  deleteCmsMedia: implementation.deleteCmsMedia.handler(({ input, context }) => withCmsCachePurgeReport(() => context.cms.media.deleteCmsMedia(input))),
});
