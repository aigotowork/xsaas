/** @aiPurpose Bind Markdown cache invalidation to the deployment's existing KV namespace. */
import "server-only";
import { env } from "cloudflare:workers";
import { createMarkdownPageCache, type MarkdownPageCache } from "@xsaas/saas-server/modules/content/representations/cache/index.ts";

export function createApplicationMarkdownPageCache(): MarkdownPageCache {
  return createMarkdownPageCache({ kv: env.KV_STORE });
}
