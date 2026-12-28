import { adminOperation } from "@xsaas/saas-server/contracts/admin-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { ADMIN_API_TAGS } from "@xsaas/saas-server/contracts/openapi-metadata.ts";
import { adminCmsEntryIdParamSchema, adminCmsEntryListSchema, adminCmsPublishResultSchema, adminListCmsEntriesQuerySchema } from "@xsaas/saas-server/modules/api/schemas/admin.schema.ts";
export const adminCmsContract = {
  adminListCmsEntries: adminOperation({
    operationId: "adminListCmsEntries",
    serverAction: false,
    tags: [ADMIN_API_TAGS.cms],
    summary: "List CMS entries in a collection",
    description: "Lists entries in one configured CMS collection across every status and locale, including " +
      "drafts, scheduled, and archived entries that the public site never renders. Reads live " +
      "database state rather than the cached public projection, so an entry edited a moment ago " +
      "is already reflected here.",
    scope: "admin:read",
    method: "GET",
    path: "/cms/entries",
    successStatus: 200,
    successDescription: "A page of CMS entries.",
    input: z.object({ query: adminListCmsEntriesQuerySchema }),
    output: adminCmsEntryListSchema,
  }),
  adminPublishCmsEntry: adminOperation({
    operationId: "adminPublishCmsEntry",
    serverAction: false,
    tags: [ADMIN_API_TAGS.cms],
    summary: "Publish a CMS entry",
    description: "Sets an entry's status to `published` and stamps `publishedAt` if it has none, which " +
      "makes it visible on the public site and attempts to update search and cached pages. " +
      "The optional `cmsMutation` reports a committed write and the outcome of each attempted " +
      "effect; a failed effect does not roll back publication. An entry that is already " +
      "published is returned unchanged, so this is safe to retry.",
    scope: "admin:write",
    method: "POST",
    path: "/cms/entries/{entryId}/publish",
    successStatus: 200,
    successDescription: "The published entry and any commit/effect report.",
    input: z.object({ params: adminCmsEntryIdParamSchema }),
    output: adminCmsPublishResultSchema,
  })
};
