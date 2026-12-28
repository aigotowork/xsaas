/** @aiPurpose Compose the cms browser bindings once for generated Actions. */
import "server-only";
import { implement } from "@orpc/server";
import { cmsContract } from "@xsaas/saas-server/contracts/browser/cms.ts";
import type { OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { CmsService } from "@xsaas/saas-server/modules/cms/index.ts";
import type { CmsImageUploader } from "@xsaas/saas-server/modules/cms/media/index.ts";
import { cmsEntriesRouter } from "./entries";
import { cmsTagsRouter } from "./tags";
import { cmsNavigationRouter } from "./navigation";
import { cmsMediaRouter } from "./media";
import { cmsVersionsRouter } from "./versions";
import { cmsWorkspaceRouter } from "./workspace";
import { cmsPickerRouter } from "./picker";
import { cmsUploadRouter } from "./upload";

/** @aiPurpose Expose the selected domain's bound procedures. @aiUsage Register against cmsContract; do not add it to an HTTP contract root. */
export const cmsRouter = implement(cmsContract).$context<CmsContext>().router({
  ...cmsEntriesRouter,
  ...cmsTagsRouter,
  ...cmsNavigationRouter,
  ...cmsMediaRouter,
  ...cmsVersionsRouter,
  ...cmsWorkspaceRouter,
  ...cmsPickerRouter,
  ...cmsUploadRouter,
});

interface CmsContext {
  operation: OperationContext;
  cms: CmsService;
  images: CmsImageUploader;
  actorId: string;
}
