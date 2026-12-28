/** @aiPurpose Adapt the native CMS image reader to the gateway HTTP boundary. */
import "server-only";
import type { CmsImageReader } from "@xsaas/saas-server/modules/cms/media/contracts.ts";
import { getIP } from "@xsaas/saas-server/runtime/utils/http/get-IP.ts";
import { CMS_IMAGE_CACHE_CONTROL } from "@xsaas/saas-server/runtime/policy/cache/cache-control.ts";
import { CACHE_TAGS, formatCacheTagHeader } from "@xsaas/saas-server/runtime/policy/cache/cache-tags.ts";
import { RATE_LIMITS, withRateLimit } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";
import { CMS_ENABLED } from "@xsaas/app/config/cms.ts";

/**
 * @aiPurpose Serve native image results with the gateway's rate and cache policy.
 * @aiUsage Supply the decoded path and a reader factory acquired only after admission.
 */
export async function GET({ request, path, createImageReader }: {
  request: Request;
  path: string;
  createImageReader(): CmsImageReader;
}): Promise<Response> {
  if (!CMS_ENABLED) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  return withRateLimit(async () => {
    try {
      const result = await createImageReader().readImage({ path: path.split("/") });
      if (result.kind === "refused") {
        return Response.json(
          { error: result.error },
          { status: result.status }
        );
      }

      const { object, contentType, key } = result;
      const headers: Record<string, string> = {
        "Content-Type": contentType,
        "Cache-Control": CMS_IMAGE_CACHE_CONTROL,
        "Cache-Tag": formatCacheTagHeader([CACHE_TAGS.cmsMedia(key)]),
        "ETag": object.httpEtag || "",
        "Last-Modified": object.uploaded.toUTCString(),
        "X-Content-Type-Options": "nosniff",
      };
      // SVG is an active document when navigated directly; sandbox it and force a download.
      const mimeEssence = contentType.split(";", 1)[0]?.trim().toLowerCase() ?? "";
      if (mimeEssence === "image/svg+xml" || mimeEssence.includes("svg")) {
        headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'; sandbox";
        headers["Content-Disposition"] = "attachment";
      }
      return new Response(object.body, { headers });
    } catch (error) {
      console.error("Error serving CMS image from R2:", error);
      return Response.json(
        { error: "Failed to serve image" },
        { status: 500 }
      );
    }
  }, { ...RATE_LIMITS.CMS_IMAGES_API, clientIp: await getIP(request.headers) });
}
