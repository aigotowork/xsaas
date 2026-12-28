import application from "../package.json" with { type: "json" };
import { resolveSiteUrl } from "@xsaas/saas-server/modules/configuration/policy/site-origin.ts";

export function getSiteUrl(productionUrl: string): string {
  return resolveSiteUrl({
    productionUrl,
    developmentUrl: `http://localhost:${application.xsaas.ports.host}`,
    override: process.env.NEXT_PUBLIC_SITE_URL,
    production: process.env.NODE_ENV === "production",
  });
}
