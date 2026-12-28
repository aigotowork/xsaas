/** @aiPurpose Project complete static search results and labeled version-pinned catalog relationships. */
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { CatalogConsoleQuery } from "@xsaas/saas-server/modules/billing/schemas/catalog-console.schema.ts";
import type { CatalogDocument } from "../catalog/contracts";
import { CATALOG_COLLECTIONS } from "./contracts";
import type { CatalogContentRegistry, CatalogDetail, CatalogEntry, CatalogIdentity, CatalogRelation } from "./contracts";

/** @aiPurpose Search the complete declared static collection. @aiUsage Validate input with catalogConsoleQuerySchema first. */
export function searchCatalog({
  document,
  content,
  locale,
  query,
}: {
  document: CatalogDocument;
  content: CatalogContentRegistry;
  locale: Locale;
  query: CatalogConsoleQuery;
}): CatalogEntry[] {
  const search = query.search.trim().toLocaleLowerCase(locale);
  return catalogEntries({ document, content, locale }).filter((entry) => {
    if (
      entry.collection !== query.collection ||
      (query.revision !== undefined && query.revision !== entry.revision)
    ) {
      return false;
    }
    if (
      entry.collection === "products" &&
      query.sales !== "all" &&
      (query.sales === "offered") !== entry.saleIds.length > 0
    ) {
      return false;
    }
    const prose = entry.content
      ? [
          entry.content.summary,
          entry.content.description,
          ...entry.content.usageNotes,
        ]
      : [];
    return [entry.id, entry.name, ...prose].some((value) =>
      value.toLocaleLowerCase(locale).includes(search),
    );
  });
}

/** @aiPurpose Explain one fixed revision and its exact incoming/outgoing references. @aiUsage Catalog details and relationship views. */
export function inspectCatalog({
  document,
  content,
  locale,
  identity,
}: {
  document: CatalogDocument;
  content: CatalogContentRegistry;
  locale: Locale;
  identity: CatalogIdentity;
}): CatalogDetail | null {
  const entries = catalogEntries({ document, content, locale });
  const entry = entries.find((candidate) =>
    sameIdentity({ left: candidate, right: identity }),
  );
  if (!entry) {
    return null;
  }
  const relations = entries.flatMap(definitionRelations);
  const dependencies = relations.filter((relation) =>
    sameIdentity({ left: relation.from, right: identity }),
  );
  return {
    entry,
    dependencies,
    dependents: relations.filter((relation) =>
      sameIdentity({ left: relation.to, right: identity }),
    ),
    revisions: entries
      .filter(
        (candidate) =>
          candidate.collection === entry.collection &&
          candidate.id === entry.id,
      )
      .sort((left, right) => right.revision - left.revision),
    related: entries.filter((candidate) =>
      dependencies.some((relation) =>
        sameIdentity({ left: candidate, right: relation.to }),
      ),
    ),
  };
}

function catalogEntries({
  document,
  content,
  locale,
}: {
  document: CatalogDocument;
  content: CatalogContentRegistry;
  locale: Locale;
}): CatalogEntry[] {
  return CATALOG_COLLECTIONS.flatMap((collection) =>
    document[collection].map(
      (definition): CatalogEntry => ({
        collection,
        id: definition.id,
        revision: definition.revision,
        name: definition.name,
        definition,
        content: content.get({
          collection,
          id: definition.id,
          revision: definition.revision,
          locale,
        }),
        saleIds:
          collection === "products"
            ? document.sales
                .filter(
                  (sale) =>
                    sale.product.id === definition.id &&
                    sale.product.revision === definition.revision,
                )
                .map((sale) => sale.id)
            : [],
      }),
    ),
  );
}

function definitionRelations(entry: CatalogEntry): CatalogRelation[] {
  const { definition } = entry;
  const from: CatalogIdentity = {
    collection: entry.collection,
    id: entry.id,
    revision: entry.revision,
  };
  switch (definition.kind) {
    case "subscription":
    case "one_time":
      return [
        ...definition.packages.map(
          (ref): CatalogRelation => ({
            from,
            to: { collection: "packages", ...ref },
            kind: "contains",
          }),
        ),
        ...definition.meters.map(
          (ref): CatalogRelation => ({
            from,
            to: { collection: "meters", ...ref },
            kind: "contains",
          }),
        ),
      ];
    case "package":
      return definition.effects.map(
        (effect): CatalogRelation => ({
          from,
          to:
            effect.kind === "credit_grant"
              ? { collection: "wallets", ...effect.wallet }
              : { collection: "entitlements", ...effect.entitlement },
          kind: "grants",
          effectId: effect.id,
        }),
      );
    case "meter":
      return [
        ...definition.requiredFeatures.map(
          (ref): CatalogRelation => ({
            from,
            to: { collection: "entitlements", ...ref },
            kind: "requires",
          }),
        ),
        ...definition.debits.map(
          (debit): CatalogRelation => ({
            from,
            to:
              debit.kind === "credit"
                ? { collection: "wallets", ...debit.wallet }
                : { collection: "entitlements", ...debit.entitlement },
            kind: "debits",
          }),
        ),
      ];
    default:
      return [];
  }
}

function sameIdentity({
  left,
  right,
}: {
  left: CatalogIdentity;
  right: CatalogIdentity;
}): boolean {
  return (
    left.collection === right.collection &&
    left.id === right.id &&
    left.revision === right.revision
  );
}
