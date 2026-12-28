/** @aiPurpose Declare the public documentation search wire contract and its shared admission policy. */
import { API_BASE_PATH } from "../policy.ts";
import { API_TAGS } from "@xsaas/saas-server/contracts/openapi-metadata.ts";
import { publicOperation } from "@xsaas/saas-server/contracts/public-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { docsSearchResponseSchema } from "@xsaas/saas-server/modules/api/schemas/content.schema.ts";
import { docsSearchQuerySchema } from "@xsaas/saas-server/contracts/schemas/docs-search.schema.ts";

/** @aiPurpose Publish URL-based documentation search. @aiUsage Register publicContentRouter in the public domain root; the browser Action retains its relative-link projection. */
export const contentContract = {
  searchPublicDocs: publicOperation({
    auth: "none",
    serverAction: false,
    basePath: API_BASE_PATH,
    operationId: "searchPublicDocs",
    method: "GET",
    path: "/docs/search",
    rateLimit: "DOCS_SEARCH",
    rateLimitKey: "ip",
    tags: [API_TAGS.content],
    summary: "Search documentation",
    description: "Searches published documentation in the requested locale without changing content. Returns up to the requested limit of matching titles, snippets, identifiers and absolute resolvedPath URLs. No login session or bearer credential is required.",
    successStatus: 200,
    successDescription: "Matching documentation with absolute URLs.",
    input: z.object({ query: docsSearchQuerySchema }),
    output: docsSearchResponseSchema,
  }),
};
