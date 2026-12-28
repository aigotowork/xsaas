/** @aiPurpose Identify localized explanations without duplicating immutable billing rules. */
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { CatalogDocument, DefinitionRef } from "../catalog/contracts";
import type { CatalogContent } from "@xsaas/saas-server/modules/billing/schemas/catalog-content.schema.ts";

/** @aiPurpose Enumerate addressable catalog subjects. @aiUsage Content schemas and console navigation. */
export const CATALOG_COLLECTIONS = [
  "products",
  "packages",
  "entitlements",
  "wallets",
  "meters",
] as const;

type CatalogCollection = (typeof CATALOG_COLLECTIONS)[number];
export type CatalogDefinition = CatalogDocument[CatalogCollection][number];

export interface CatalogIdentity extends DefinitionRef {
  collection: CatalogCollection;
}

export interface CatalogContentRegistry {
  get(input: CatalogIdentity & { locale: Locale }): CatalogContent | null;
}

export interface CatalogEntry extends CatalogIdentity {
  name: string;
  definition: CatalogDefinition;
  content: CatalogContent | null;
  saleIds: string[];
}

export interface CatalogRelation {
  from: CatalogIdentity;
  to: CatalogIdentity;
  kind: "contains" | "grants" | "debits" | "requires";
  effectId?: string;
}

export interface CatalogDetail {
  entry: CatalogEntry;
  dependencies: CatalogRelation[];
  dependents: CatalogRelation[];
  revisions: CatalogEntry[];
  related: CatalogEntry[];
}
