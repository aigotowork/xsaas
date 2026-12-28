import { SITE_URL } from "@xsaas/app/config/constants.ts";
import { EMAIL_LOGO } from "./logo.ts";

export const SITE_LOGO_URL = new URL(EMAIL_LOGO.pathname, SITE_URL).href;
export const EMAIL_LOGO_IMAGE = { url: SITE_LOGO_URL, width: EMAIL_LOGO.width, height: EMAIL_LOGO.height } as const;
