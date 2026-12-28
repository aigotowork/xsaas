/** @aiPurpose Serve RFC 9116 contact discovery without extending its fixed expiry. */
import "server-only";

import { publicSiteConfig } from "@xsaas/app/config/public-site.ts";
import { SITE_URL } from "@xsaas/app/config/constants.ts";
import { buildSecurityTxt } from "@xsaas/saas-server/modules/public-site/index.ts";

/** @aiPurpose Expose the configured security contact while the document remains valid. @aiUsage GET /.well-known/security.txt; expired or invalid configuration returns 503. */
export function GET() {
  const document = buildSecurityTxt({
    siteUrl: SITE_URL,
    securityEmail: publicSiteConfig.securityEmail,
    expires: publicSiteConfig.securityTxtExpires,
    now: Date.now(),
  });

  return new Response(document ?? "Security contact document is unavailable.\n", {
    status: document === null ? 503 : 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
