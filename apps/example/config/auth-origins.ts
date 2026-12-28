import application from "../package.json" with { type: "json" };
import { selectTrustedAuthOrigins } from "@xsaas/saas-server/modules/configuration/policy/site-origin.ts";
import { SITE_URL } from "./constants.ts";

export function getTrustedAuthOrigins(): string[] {
  const { host, client, admin } = application.xsaas.ports;
  return selectTrustedAuthOrigins({ siteUrl: SITE_URL, development: process.env.NODE_ENV === "development", ports: [host, client, admin] });
}
