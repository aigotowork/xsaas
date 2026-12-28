import type { AdminBillingDependencies } from "../ports";
/** @aiPurpose Compose live-admin catalog search/detail from immutable rules and reviewed explanations. */
import "server-only";
import { cache } from "react";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { inspectCatalog, searchCatalog } from "@xsaas/saas-server/modules/billing/catalog-content/selectors.ts";
import type { CatalogIdentity } from "@xsaas/saas-server/modules/billing/catalog-content/contracts.ts";
import { getReadiness } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import { getProductReadiness } from "@xsaas/saas-server/modules/billing/commerce/bindings.ts";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";
import { catalogConsoleQuerySchema, type CatalogConsoleQuery } from "@xsaas/saas-server/modules/billing/schemas/catalog-console.schema.ts";
import type { CatalogBindingsView, CatalogCollectionView, CatalogDetailView } from "./catalog-contracts";

const READINESS_BATCH_SIZE = 10;

/** @aiPurpose Find all matching published catalog versions after live authorization. @aiUsage Server catalog collection page. */
export async function readCatalogCollection({ dependencies, input: {
  locale,
  query,
} }: { dependencies: AdminBillingDependencies; input: {
  locale: Locale;
  query: CatalogConsoleQuery;
} }): Promise<CatalogCollectionView> {
  await dependencies.requireAdmin();
  const parsed = catalogConsoleQuerySchema.parse(query);
  const document = dependencies.runtime.registry.document;
  const entries = searchCatalog({
    document,
    content: dependencies.content,
    locale,
    query: parsed,
  });
  const readiness =
    parsed.collection === "products" ? await readProductReadiness(dependencies) : [];
  return { query: parsed, entries, total: entries.length, readiness };
}

/** @aiPurpose Inspect exact rule identity with incoming and outgoing references. @aiUsage Server fixed-version detail page. */
export async function readCatalogDetail({ dependencies, input: {
  locale,
  identity,
} }: { dependencies: AdminBillingDependencies; input: {
  locale: Locale;
  identity: CatalogIdentity;
} }): Promise<CatalogDetailView | null> {
  await dependencies.requireAdmin();
  const detail = inspectCatalog({
    document: dependencies.runtime.registry.document,
    content: dependencies.content,
    locale,
    identity,
  });
  if (!detail) {
    return null;
  }
  const readiness =
    identity.collection === "products"
      ? ((await readProductReadiness(dependencies)).find(
          (entry) =>
            entry.id === identity.id && entry.revision === identity.revision,
        )?.readiness ?? null)
      : null;
  return { ...detail, readiness };
}

/** @aiPurpose Read configured binding readiness once per request for every published product. @aiUsage Catalog/binding/detail server views. */
const readProductReadiness = cache(async (dependencies: AdminBillingDependencies) => {
  await dependencies.requireAdmin();
  return mapInBatches({
    items: dependencies.runtime.registry.document.products,
    batchSize: READINESS_BATCH_SIZE,
    fn: async (product) => ({
      id: product.id,
      revision: product.revision,
      readiness: await getReadiness({
        productRef: { id: product.id, revision: product.revision }, runtime: dependencies.runtime }),
    }),
  });
});

/** @aiPurpose Explain current environment readiness alongside retained provider mappings. @aiUsage Staff bindings page; never contacts or writes Stripe. */
export async function readCatalogBindings(
  { dependencies, input: locale }: { dependencies: AdminBillingDependencies; input: Locale },
): Promise<CatalogBindingsView> {
  await dependencies.requireAdmin();
  const products = await readCatalogCollection({ dependencies, input: {
    locale,
    query: catalogConsoleQuerySchema.parse({}),
  } });
  const config = dependencies.runtime.checkout.configuredScope;
  const registry = dependencies.runtime.registry;
  return {
    products,
    environment: { accountId: config.accountId || null, mode: config.mode },
    bindings: dependencies.runtime.bindings.map((binding) => ({
      binding,
      readiness: getProductReadiness({
        bindings: dependencies.runtime.bindings,
        scope: binding,
        product: registry.getProduct(binding.productRef),
      }),
    })),
  };
}
