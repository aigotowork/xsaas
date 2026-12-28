/** @aiPurpose Bind the browser media picker to the native CMS media reader. */
import "server-only";
import { implement } from "@orpc/server";
import { cmsContract } from "@xsaas/saas-server/contracts/browser/cms.ts";
import type { CmsService } from "@xsaas/saas-server/modules/cms/index.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

const implementation = implement({ listCmsMediaForPicker: cmsContract.listCmsMediaForPicker }).$context<{ operation: OperationContext; cms: CmsService }>().use(operationMiddleware);

export const cmsPickerRouter = implementation.router({
  listCmsMediaForPicker: implementation.listCmsMediaForPicker.handler(({ input, context }) => context.cms.media.listCmsMediaForPicker(input)),
});
