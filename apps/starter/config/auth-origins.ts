import application from "../package.json" with { type: "json" };
import { selectTrustedAuthOrigins } from "@xsaas/saas-server/modules/configuration/policy/site-origin.ts";
import { SITE_URL } from "./constants.ts";

/** Resolve the separate local Admin document only on the configured Host. */
export function getStandaloneAdminOrigin(host: string | null): string | undefined {
  const site = new URL(SITE_URL);
  if (host !== site.host) {
    return undefined;
  }
  const admin = new URL(site);
  admin.port = String(application.xsaas.ports.admin);
  return admin.origin !== site.origin && getTrustedAuthOrigins().includes(admin.origin) ? admin.origin : undefined;
}

export { selectTrustedAuthOrigins } from "@xsaas/saas-server/modules/configuration/policy/site-origin.ts";

/** Resolve finite configured browser origins; request headers never expand this trust set. */
export function getTrustedAuthOrigins(): string[] {
  const { host, client, admin } = application.xsaas.ports;
  return selectTrustedAuthOrigins({ siteUrl: SITE_URL, development: process.env.NODE_ENV === "development", ports: [host, client, admin] });
}
