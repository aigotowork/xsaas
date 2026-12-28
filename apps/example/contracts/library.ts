import { publicOperation } from "@xsaas/saas-server/contracts/public-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";

export const exampleArticlesSchema = z.object({
  application: z.string().max(64),
  observedAt: z.date(),
  articles: z.array(z.object({ id: z.string().max(255), title: z.string().max(255), description: z.string().max(1000), pathname: z.string().max(1024) })).max(200),
});

export const exampleContract = {
  listExampleArticles: publicOperation({
    auth: "none", serverAction: "example", operationId: "listExampleArticles", method: "GET", path: "/articles",
    summary: "List published library articles", description: "Returns this application's published library articles and the observation time. Drafts and unserved routes are excluded by the shared content service.",
    input: z.object({}), output: exampleArticlesSchema,
  }),
};

