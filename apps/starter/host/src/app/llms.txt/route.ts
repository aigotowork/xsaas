import { createApplicationSeoPageService } from "@xsaas/saas-server/composition/seo/index.ts";
import { DOCS_LLMS_TXT_CACHE_CONTROL } from "@xsaas/saas-server/runtime/policy/cache/cache-control.ts";
import { formatCacheTagHeader } from "@xsaas/saas-server/runtime/policy/cache/cache-tags.ts";
import { buildContentLlmsTxt } from "@xsaas/saas-server/modules/content/discovery/index.ts";
import { withLlmsDescribedByLinkHeader } from "@xsaas/saas-server/modules/content/representations/index.ts";
import { CACHE_TAGS } from "@xsaas/saas-cloudflare/runtime/cache.ts";

const LLMS_TXT_CACHE_TAGS = [
  CACHE_TAGS.cmsNavigation("docs"), CACHE_TAGS.cmsCollection("docs"), CACHE_TAGS.cmsCollection("blog"),
];

export async function GET() {
  try {
    const body = await buildContentLlmsTxt({ pages: createApplicationSeoPageService() });
    return withLlmsDescribedByLinkHeader({ response: new Response(body, {
      headers: {
        "content-type": "text/plain; charset=utf-8", "cache-control": DOCS_LLMS_TXT_CACHE_CONTROL,
        "cache-tag": formatCacheTagHeader(LLMS_TXT_CACHE_TAGS),
      },
    }) });
  } catch {
    return Response.json({ error: "CONTENT_UNAVAILABLE" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
