/** @aiPurpose Describe public documentation search results with absolute resolved URLs. */
import { z } from "@xsaas/saas-server/contracts/validation.ts";

/** @aiPurpose Validate the public search projection. @aiUsage HTTP exposes absolute links; the existing browser search retains its relative-link projection. */
export const docsSearchResponseSchema = z.object({
  results: z.array(z.object({
    entryId: z.string(),
    title: z.string(),
    slug: z.string(),
    seoDescription: z.string().nullable(),
    resolvedPath: z.url(),
    snippet: z.string(),
  })),
});
