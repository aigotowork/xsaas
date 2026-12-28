import { ENABLED_LOCALES, LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";

// Shared locale/auto-translate trio for the CMS "create translation" actions
// (entries and tags), so their locale rules can never drift apart.
export const cmsTranslationTargetFields = {
  // Source can be any catalog locale (the row already exists); only the target
  // is restricted to served locales below.
  sourceLocale: z.enum(LOCALES),
  // Only served locales are valid targets — with i18n disabled this rejects
  // creating orphan translations that would never be routed to.
  targetLocale: z.enum(ENABLED_LOCALES),
  // Auto-translate the seeded copy by default; pass false for a verbatim copy.
  autoTranslate: z.boolean().prefault(true),
};
