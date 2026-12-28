import { z } from "../../../contracts/validation.ts";
import { catalogDocumentSchema, catalogManifestSchema, definitionRefSchema } from "./schemas.ts";
import { calculateMeterAmount } from "./pricing.ts";
import type { CatalogDocument, CatalogRelease, CatalogSources, DefinitionRef, DefinitionScope, EntitlementDefinition, MeterDefinition, PackageEffect, PackageDefinition, ProductDefinition, WalletDefinition } from "./contracts.ts";

const COLLECTIONS = ["entitlements", "wallets", "packages", "products", "meters"] as const;

export interface CatalogRegistry {
  document: CatalogDocument;
  getEntitlement(ref: DefinitionRef): EntitlementDefinition;
  getWallet(ref: DefinitionRef): WalletDefinition;
  getPackage(ref: DefinitionRef): PackageDefinition;
  getProduct(ref: DefinitionRef): ProductDefinition;
  getMeter(ref: DefinitionRef): MeterDefinition;
  getSale(id: string): ProductDefinition;
}

export function createCatalogRegistry(input: unknown): CatalogRegistry {
  const document = catalogDocumentSchema.parse(input);
  validateIdentities(document);
  const entitlements = indexDefinitions(document.entitlements);
  const wallets = indexDefinitions(document.wallets);
  const packages = indexDefinitions(document.packages);
  const products = indexDefinitions(document.products);
  const meters = indexDefinitions(document.meters);
  const registry: CatalogRegistry = {
    document,
    getEntitlement: (ref) => lookup({ index: entitlements, ref, collection: "entitlement" }),
    getWallet: (ref) => lookup({ index: wallets, ref, collection: "wallet" }),
    getPackage: (ref) => lookup({ index: packages, ref, collection: "package" }),
    getProduct: (ref) => lookup({ index: products, ref, collection: "product" }),
    getMeter: (ref) => lookup({ index: meters, ref, collection: "meter" }),
    getSale(id) {
      const sale = document.sales.find((entry) => entry.id === id);
      if (!sale) {
        throw new Error(`catalog_unknown_sale: ${id}`);
      }
      return registry.getProduct(sale.product);
    },
  };
  validateReferences(registry);
  freezeJson(document);
  return Object.freeze(registry);
}

export function catalogFromSources({ manifest: input, sources }: { manifest: unknown; sources: Record<string, unknown> }): CatalogDocument {
  const manifest = catalogManifestSchema.parse(input);
  assertUnique({ values: manifest.releases.map((release) => release.id), context: "release" });
  const paths = manifest.releases.flatMap((release) => release.definitions);
  assertUnique({ values: paths, context: "definition_path" });
  const collections = { entitlements: [] as unknown[], wallets: [] as unknown[], packages: [] as unknown[], products: [] as unknown[], meters: [] as unknown[] };
  for (const path of paths) {
    if (!Object.hasOwn(sources, path)) {
      throw new Error(`catalog_missing_source: ${path}`);
    }
    const collection = COLLECTIONS.find((value) => path.startsWith(`${value}/`));
    const identity = z.looseObject(definitionRefSchema.shape).parse(sources[path]);
    if (!collection || path !== `${collection}/${identity.id}/${identity.revision}.json`) {
      throw new Error(`catalog_source_identity_mismatch: ${path}`);
    }
    collections[collection].push(sources[path]);
  }
  for (const path of Object.keys(sources)) {
    if (!paths.includes(path)) {
      throw new Error(`catalog_unlisted_source: ${path}`);
    }
  }
  return catalogDocumentSchema.parse({ schemaVersion: 1, ...collections, sales: manifest.sales });
}

export function sourcesFromRelease(release: CatalogRelease): Record<string, unknown> {
  const sources: Record<string, unknown> = {};
  for (const collection of COLLECTIONS) {
    for (const definition of release[collection]) {
      sources[`${collection}/${definition.id}/${definition.revision}.json`] = definition;
    }
  }
  return sources;
}

export function validateCatalogManifest({ current, baseline }: { current: CatalogSources; baseline?: CatalogSources }): CatalogRegistry {
  const currentManifest = catalogManifestSchema.parse(current.manifest);
  const registry = createCatalogRegistry(catalogFromSources(current));
  if (baseline !== undefined) {
    const previousManifest = catalogManifestSchema.parse(baseline.manifest);
    const previous = createCatalogRegistry(catalogFromSources(baseline));
    validatePublishedCatalog({ current: registry.document, baseline: previous.document });
    for (const original of previousManifest.releases) {
      const retained = currentManifest.releases.find((release) => release.id === original.id);
      if (!equalJson({ left: original, right: retained })) {
        throw new Error(`catalog_published_release_mutation: ${original.id}`);
      }
      for (const path of original.definitions) {
        if (!equalJson({ left: baseline.sources[path], right: current.sources[path] })) {
          throw new Error(`catalog_published_source_mutation: ${path}`);
        }
      }
    }
  }
  return registry;
}

export function validatePublishedCatalog({ current, baseline }: { current: CatalogDocument; baseline: CatalogDocument }): void {
  for (const collection of COLLECTIONS) {
    for (const original of baseline[collection]) {
      const retained = current[collection].find((entry) => definitionKey(entry) === definitionKey(original));
      if (!equalJson({ left: original, right: retained })) {
        throw new Error(`catalog_published_mutation: ${collection}/${definitionKey(original)}`);
      }
    }
  }
}

export function definitionKey(ref: DefinitionRef): string {
  return `${ref.id}@${ref.revision}`;
}

export function equalJson({ left, right }: { left: unknown; right: unknown }): boolean {
  if (left === right) {
    return true;
  }
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((value, index) => equalJson({ left: value, right: right[index] }));
  }
  if (!left || !right || typeof left !== "object" || typeof right !== "object" || Array.isArray(left) || Array.isArray(right)) {
    return false;
  }
  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  const keys = Object.keys(leftRecord);
  return keys.length === Object.keys(rightRecord).length && keys.every((key) => Object.hasOwn(rightRecord, key) && equalJson({ left: leftRecord[key], right: rightRecord[key] }));
}

function indexDefinitions<T extends DefinitionRef>(definitions: T[]): Map<string, T> {
  return new Map(definitions.map((entry) => [definitionKey(entry), entry]));
}

function lookup<T>({ index, ref, collection }: { index: Map<string, T>; ref: DefinitionRef; collection: string }): T {
  const definition = index.get(definitionKey(ref));
  if (!definition) {
    throw new Error(`catalog_unknown_definition: ${collection}/${definitionKey(ref)}`);
  }
  return definition;
}

function assertUnique({ values, context }: { values: string[]; context: string }): void {
  if (new Set(values).size !== values.length) {
    throw new Error(`catalog_duplicate: ${context}`);
  }
}

function validateIdentities(document: CatalogDocument): void {
  const semanticIds = new Map<string, { collection: string; meaning: unknown }>();
  for (const collection of COLLECTIONS) {
    assertUnique({ values: document[collection].map(definitionKey), context: collection });
    for (const entry of document[collection]) {
      const meaning = semanticMeaning(entry);
      const original = semanticIds.get(entry.id);
      if (original && (original.collection !== collection || !equalJson({ left: original.meaning, right: meaning }))) {
        throw new Error(`catalog_semantic_id_changed: ${entry.id}; use a new id`);
      }
      semanticIds.set(entry.id, { collection, meaning });
    }
  }
  assertUnique({ values: document.sales.map((sale) => sale.id), context: "sale" });
}

function semanticMeaning(entry: CatalogDocument[typeof COLLECTIONS[number]][number]) {
  return {
    kind: entry.kind,
    scope: "scope" in entry ? entry.scope : undefined,
    unit: "unit" in entry ? entry.unit.id : undefined,
    period: "period" in entry ? entry.period : undefined,
    usageUnit: "usageUnit" in entry ? entry.usageUnit.id : undefined,
    currency: "price" in entry ? entry.price.currency : undefined,
  };
}

function validateReferences(registry: CatalogRegistry): void {
  for (const packageDefinition of registry.document.packages) {
    validatePackage({ registry, packageDefinition });
  }
  for (const meter of registry.document.meters) {
    validateMeter({ registry, meter });
  }
  for (const product of registry.document.products) {
    validateProduct({ registry, product });
  }
  for (const sale of registry.document.sales) {
    registry.getProduct(sale.product);
  }
}

function validatePackage({ registry, packageDefinition }: { registry: CatalogRegistry; packageDefinition: PackageDefinition }): void {
  assertUnique({ values: packageDefinition.effects.map((effect) => effect.id), context: `effects/${definitionKey(packageDefinition)}` });
  let packageScope: DefinitionScope | undefined;
  for (const effect of packageDefinition.effects) {
    const scope = validatePackageEffect({ registry, effect });
    if (packageScope && !equalJson({ left: packageScope, right: scope })) {
      throw new Error(`catalog_package_scope_mismatch: ${packageDefinition.id}`);
    }
    packageScope = scope;
  }
}

function validatePackageEffect({ registry, effect }: { registry: CatalogRegistry; effect: PackageEffect }): DefinitionScope {
  if (effect.kind === "credit_grant") {
    return validateCreditEffect({ registry, effect });
  }
  const definition = registry.getEntitlement(effect.entitlement);
  if (effect.kind !== definition.kind) {
    throw new Error(`catalog_effect_kind_mismatch: ${effect.id}`);
  }
  if ("amount" in effect && "unit" in definition && effect.amount > definition.unit.maximum) {
    throw new Error(`catalog_amount_exceeds_unit: ${effect.id}`);
  }
  return definition.scope;
}

function validateCreditEffect({ registry, effect }: { registry: CatalogRegistry; effect: Extract<PackageEffect, { kind: "credit_grant" }> }): DefinitionScope {
  const definition = registry.getWallet(effect.wallet);
  if (effect.amount > definition.unit.maximum) {
    throw new Error(`catalog_amount_exceeds_unit: ${effect.id}`);
  }
  if (effect.schedule.kind !== "recurring" && effect.expiry.kind === "grant_period_end") {
    throw new Error(`catalog_period_expiry_without_period: ${effect.id}`);
  }
  return definition.scope;
}

function validateMeter({ registry, meter }: { registry: CatalogRegistry; meter: MeterDefinition }): void {
  const debitIds: string[] = [];
  for (const debit of meter.debits) {
    const definition = debit.kind === "credit" ? registry.getWallet(debit.wallet) : registry.getEntitlement(debit.entitlement);
    if (definition.kind === "feature" || definition.kind === "capacity") {
      throw new Error(`catalog_meter_quota_mismatch: ${meter.id}`);
    }
    if (!equalJson({ left: meter.scope, right: definition.scope })) {
      throw new Error(`catalog_meter_scope_mismatch: ${meter.id}`);
    }
    debitIds.push(`${debit.kind}/${definition.id}`);
    calculateMeterAmount({ strategy: debit.strategy, usage: meter.usageUnit.maximum, maximum: definition.unit.maximum });
  }
  assertUnique({ values: debitIds, context: `debits/${definitionKey(meter)}` });
  assertUnique({ values: meter.requiredFeatures.map(definitionKey), context: `features/${definitionKey(meter)}` });
  for (const featureRef of meter.requiredFeatures) {
    const feature = registry.getEntitlement(featureRef);
    if (feature.kind !== "feature" || !equalJson({ left: feature.scope, right: meter.scope })) {
      throw new Error(`catalog_meter_feature_mismatch: ${meter.id}`);
    }
  }
}

function validateProduct({ registry, product }: { registry: CatalogRegistry; product: ProductDefinition }): void {
  if ((product.kind === "subscription") !== Boolean(product.price.interval) || (product.kind === "one_time" && product.trialDays !== undefined)) {
    throw new Error(`catalog_product_interval_mismatch: ${product.id}`);
  }
  assertUnique({ values: product.packages.map(definitionKey), context: `packages/${definitionKey(product)}` });
  assertUnique({ values: product.meters.map(definitionKey), context: `meters/${definitionKey(product)}` });
  const effects = product.packages.flatMap((ref) => registry.getPackage(ref).effects);
  for (const effect of effects) {
    validateProductEffect({ product, effect });
  }
  const scopes = effects.map((effect) => effect.kind === "credit_grant" ? registry.getWallet(effect.wallet).scope : registry.getEntitlement(effect.entitlement).scope);
  scopes.push(...product.meters.map((ref) => registry.getMeter(ref).scope));
  if (scopes.some((scope) => !equalJson({ left: scopes[0], right: scope }))) {
    throw new Error(`catalog_product_scope_mismatch: ${product.id}`);
  }
  if (BigInt(product.price.amountMinor) * BigInt(product.maximumQuantity) > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(`catalog_product_price_overflow: ${product.id}`);
  }
}

function validateProductEffect({ product, effect }: { product: ProductDefinition; effect: PackageEffect }): void {
  const subscriptionEffect = effect.kind === "credit_grant" ? effect.schedule.kind === "recurring" : effect.validity === "subscription_access";
  if (product.kind === "one_time" && subscriptionEffect) {
    throw new Error(`catalog_one_time_subscription_effect: ${product.id}/${effect.id}`);
  }
  if (product.price.amountMinor === 0 && effect.kind === "credit_grant" && effect.eligibility === "paid_coverage") {
    throw new Error(`catalog_free_paid_effect: ${product.id}/${effect.id}`);
  }
}

function freezeJson(value: unknown): void {
  if (!value || typeof value !== "object") {
    return;
  }
  for (const child of Object.values(value)) {
    if (child && typeof child === "object") {
      freezeJson(child);
    }
  }
  Object.freeze(value);
}
