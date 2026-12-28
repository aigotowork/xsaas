import { createApplicationSiteIdentity } from "@xsaas/saas-server/contracts/policy.ts";
import { getSiteUrl } from "./site.ts";

export * from "@xsaas/saas-server/contracts/policy.ts";
export const { SITE_NAME, SITE_URL, SITE_DOMAIN } = createApplicationSiteIdentity({
  siteName: "Fieldnotes",
  siteUrl: getSiteUrl("https://fieldnotes.example.invalid"),
});

// Distinct names prevent a sibling application's cookie from selecting this session store.
export const SESSION_COOKIE_NAME = "fieldnotes_session";
export const AUTH_SESSION_PRESENT_COOKIE_NAME = "fieldnotes_session_present";
