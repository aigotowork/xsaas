/** @aiPurpose Read Worker bindings and optional forwarded metadata without acquiring a Next request scope. */
import "server-only";

import { env as workerEnv } from "cloudflare:workers";
import { readCloudflareRequestContext, type CloudflareRequestContext } from "./cf-context-fields.ts";

export interface CloudflareContext {
  cf?: CloudflareRequestContext;
  env: typeof workerEnv;
}

/** @aiPurpose Read bindings for HTTP, cron, queue or email. @aiUsage Supply Worker-normalized requestHeaders for metadata; framework pages use the saas-vinext adapter. */
export async function getCloudflareContext({ requestHeaders }: { requestHeaders?: Headers } = {}): Promise<CloudflareContext> {
  return { env: workerEnv, cf: requestHeaders ? readCloudflareRequestContext(requestHeaders) : undefined };
}
