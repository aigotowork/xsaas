import type { CmsAdministration } from "@xsaas/saas-server/modules/cms/index.ts";
import "server-only";
import { implement } from "@orpc/server";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { adminCmsContract } from "@xsaas/saas-server/contracts/admin/cms.ts";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";

import { withCmsCachePurgeReport } from "@xsaas/saas-server/modules/cms/cache/cms-cache-purge-report.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { adminCmsEntryListSchema, adminCmsEntrySchema, adminCmsPublishResultSchema } from "@xsaas/saas-server/modules/api/schemas/admin.schema.ts";
type CmsEntryResponse = z.output<typeof adminCmsEntrySchema>;
/** The heavy `content` and `fields` columns are deliberately absent: this is an index, not a read. */
function toCmsEntryResponse(entry: {
  id: string;
  collection: string;
  slug: string;
  title: string;
  status: string;
  locale: string | null;
  publishedAt: Date | null;
  updatedAt: Date | null;
}): CmsEntryResponse {
  return {
    id: entry.id,
    collection: entry.collection,
    slug: entry.slug,
    title: entry.title,
    status: entry.status,
    locale: entry.locale,
    publishedAt: entry.publishedAt ? entry.publishedAt.toISOString() : null,
    updatedAt: entry.updatedAt ? entry.updatedAt.toISOString() : null,
  };
}
const adminCmsImplementation = implement(adminCmsContract).$context<{ operation: OperationContext; cms: CmsAdministration }>().use(operationMiddleware);
export const adminCmsRouter = adminCmsImplementation.router({
  adminListCmsEntries: adminCmsImplementation.adminListCmsEntries.handler(async ({ input: request, context }) => {
    const { collection, page, pageSize } = request.query;
    const result = await context.cms.listAdminCmsEntries({
      collectionSlug: collection,
      page,
      pageSize,
    });
    return {
      ...result,
      entries: result.entries.map(toCmsEntryResponse),
    } satisfies z.output<typeof adminCmsEntryListSchema>;
  }),
  adminPublishCmsEntry: adminCmsImplementation.adminPublishCmsEntry.handler(async ({ input: request, context }) => {
    const { entryId } = request.params;
    const result = await withCmsCachePurgeReport(async () => {
      const updated = await context.cms.publishCmsEntryNow({ entryId });
      if (!updated) {
        throw new ActionError("NOT_FOUND", "CMS entry not found");
      }
      return { entry: toCmsEntryResponse(updated) };
    });
    return {
      ...result.entry,
      ...(result.cmsMutation ? { cmsMutation: result.cmsMutation } : {}),
    } satisfies z.output<typeof adminCmsPublishResultSchema>;
  })
});
