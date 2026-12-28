import { createApplicationSiteIdentity } from "@xsaas/saas-server/contracts/policy.ts";
import { getSiteUrl } from "./site.ts";

export * from "@xsaas/saas-server/contracts/policy.ts";
export { I18N_ENABLED } from "./i18n/config.ts";
export const { SITE_NAME, SITE_URL, SITE_DOMAIN } = createApplicationSiteIdentity({
  siteName: "Lumen Library",
  siteUrl: getSiteUrl("https://lumen.example.invalid"),
});

export const REDIRECT_AFTER_SIGN_IN = "/dashboard/reading-list";

// Distinct names prevent a sibling application's cookie from selecting this session store.
export const SESSION_COOKIE_NAME = "lumen_library_session";
export const AUTH_SESSION_PRESENT_COOKIE_NAME = "lumen_library_session_present";

