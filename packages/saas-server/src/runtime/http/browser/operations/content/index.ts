/** @aiPurpose Compose the content browser bindings once for generated Actions. */
import "server-only";
import { implement } from "@orpc/server";
import { contentContract } from "@xsaas/saas-server/contracts/browser/content.ts";
import type { OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { DocsReader } from "@xsaas/saas-server/modules/content/docs/index.ts";
import type { SeoCheckService } from "@xsaas/saas-server/modules/seo/checks/index.ts";
import { contentSeoRouter } from "./seo";
import { contentDocsRouter } from "./docs";

/** @aiPurpose Expose the selected domain's bound procedures. @aiUsage Register against contentContract; do not add it to an HTTP contract root. */
export const contentRouter = implement(contentContract).$context<ContentContext>().router({
  ...contentSeoRouter,
  ...contentDocsRouter,
});

interface ContentContext {
  operation: OperationContext;
  docs: DocsReader;
  seo: SeoCheckService;
}
