import { coerceNumber, requiredString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { SEARCH_QUERY_MAX_LENGTH } from "../policy.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";

export const docsSearchQuerySchema = z.object({
  q: requiredString().trim().max(SEARCH_QUERY_MAX_LENGTH),
  limit: (coerceNumber().int().min(1).max(20)).prefault(8),
  // Scope results to the active locale so /es searches don't surface English rows.
  // Only served locales are valid — with i18n disabled this narrows to the default.
  locale: z.enum(ENABLED_LOCALES).prefault(DEFAULT_LOCALE),
});

// oxlint-disable project/no-unused-module-exports -- Schemas intentionally export validation contracts and inferred types together.
// fallow-ignore-next-line unused-type
export type DocsSearchQuery = z.output<typeof docsSearchQuerySchema>;
// oxlint-enable project/no-unused-module-exports
