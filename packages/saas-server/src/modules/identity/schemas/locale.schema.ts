import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";

// The served set, not the full catalog: a stored preference for a locale that is not routed
// would send the next sign-in to a URL that does not exist.
export const setUserLocaleSchema = z.object({
  locale: z.enum(ENABLED_LOCALES),
});
