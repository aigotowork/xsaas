import "server-only";
import { env } from "cloudflare:workers";
import { createCmsImageReader } from "@xsaas/saas-server/modules/cms/media/images.ts";
import type { CmsImageReader } from "@xsaas/saas-server/modules/cms/media/contracts.ts";

export function createApplicationCmsImageReader(): CmsImageReader {
  return createCmsImageReader({
    configured: () => Boolean(env.R2_BUCKET),
    async readObject(key) {
      const object = await env.R2_BUCKET.get(key);
      return object ? { body: object.body, contentType: object.httpMetadata?.contentType, httpEtag: object.httpEtag, uploaded: object.uploaded } : null;
    },
  });
}
