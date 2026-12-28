/** @aiPurpose Keep File upload at the browser boundary and delegate bytes and writes to the native uploader. */
import "server-only";
import { implement } from "@orpc/server";
import { cmsContract } from "@xsaas/saas-server/contracts/browser/cms.ts";
import type { CmsImageUploader } from "@xsaas/saas-server/modules/cms/media/index.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

const implementation = implement({ uploadImage: cmsContract.uploadImage }).$context<{ operation: OperationContext; images: CmsImageUploader; actorId: string }>().use(operationMiddleware);

export const cmsUploadRouter = implementation.router({
  uploadImage: implementation.uploadImage.handler(({ input, context }) => context.images.uploadImage({ ...input, uploadedBy: context.actorId })),
});
