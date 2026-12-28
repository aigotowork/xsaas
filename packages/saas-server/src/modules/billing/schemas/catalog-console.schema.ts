/** @aiPurpose Parse bounded full-catalog search and fixed-version route identities. */
import { CATALOG_COLLECTIONS } from "@xsaas/saas-server/modules/billing/catalog-content/contracts.ts";
import { definitionRefSchema } from "@xsaas/saas-server/modules/billing/catalog/schemas.ts";
import { maxString, z } from "@xsaas/saas-server/contracts/validation.ts";

/** @aiPurpose Validate catalog search scope. @aiUsage Server page query and full static collection selector. */
export const catalogConsoleQuerySchema = z.object({
  collection: z.enum(CATALOG_COLLECTIONS).prefault("products"),
  search: (maxString(300)).prefault(""),
  revision: definitionRefSchema.shape.revision.optional(),
  sales: z.enum(["all", "offered", "not_offered"]).prefault("all"),
  page: (z.number().int().min(1)).prefault(1),
  pageSize: (z.number().int().min(1).max(100)).prefault(25),
  selected: (maxString(300)).optional(),
});

/** @aiPurpose Validate an exact addressable catalog definition. @aiUsage Detail route parameters. */
export const catalogIdentitySchema = z.object({
  collection: z.enum(CATALOG_COLLECTIONS),
  ...definitionRefSchema.shape,
});

export type CatalogConsoleQuery = z.output<typeof catalogConsoleQuerySchema>;
