/** @aiPurpose Acquire forwarded Cloudflare metadata only within the Vinext page request boundary. */
import "server-only";

import { headers } from "next/headers";
import { cache } from "react";
import { getCloudflareContext as readWorkerContext } from "@xsaas/saas-cloudflare/runtime/cloudflare-context.ts";

/** @aiPurpose Read request metadata and bindings for an RSC render. @aiUsage Use the Cloudflare runtime entry directly outside App Router scope. */
export const getCloudflareContext = cache(async () => {
  let requestHeaders: Headers;
  try {
    requestHeaders = await headers();
  } catch {
    return readWorkerContext();
  }
  return readWorkerContext({ requestHeaders });
});
