import type { CombinedCreditGrant, CombinedEntitlement, DefinitionRef, EntitlementDefinition, GrantAmount, GrantedEntitlementEffect, ResolvedPackageEffect } from "./contracts.ts";
import { combineGrantAmounts } from "./amounts.ts";
import { assertIntegerBound, boundedBigInt, quoteProduct } from "./pricing.ts";
import { definitionKey, type CatalogRegistry } from "./registry.ts";

export function resolvePackages({ registry, packages, quantity = 1 }: { registry: CatalogRegistry; packages: DefinitionRef[]; quantity?: number }): ResolvedPackageEffect[] {
  assertIntegerBound({ amount: quantity, maximum: Number.MAX_SAFE_INTEGER, minimum: 1 });
  if (new Set(packages.map(definitionKey)).size !== packages.length) {
    throw new Error("catalog_duplicate_package_selection");
  }
  return packages.flatMap((ref) => {
    const definition = registry.getPackage(ref);
    return definition.effects.map((effect) => ({ package: { id: definition.id, revision: definition.revision }, effect, quantity }));
  });
}

export function resolveProduct({ registry, product, quantity = 1 }: { registry: CatalogRegistry; product: DefinitionRef; quantity?: number }) {
  const definition = registry.getProduct(product);
  const price = quoteProduct({ registry, product, quantity });
  return { product: definition, ...price, effects: resolvePackages({ registry, packages: definition.packages, quantity }) };
}

export function resolveLegacyPackages({ registry, planId, active, addons = {}, interval = "month" }: { registry: CatalogRegistry; planId: string | null | undefined; active: boolean; addons?: Record<string, number> | null; interval?: "month" | "year" }): ResolvedPackageEffect[] {
  const id = planId ?? "free";
  const selected = registry.getProduct(legacyProductRef({ id, interval }));
  const product = active ? selected : registry.getProduct({ id: "free-monthly", revision: 1 });
  const effects = resolveProduct({ registry, product }).effects;
  if (!active) {
    return effects;
  }
  for (const [id, quantity] of Object.entries(addons ?? {})) {
    const addon = registry.getProduct(legacyProductRef({ id, interval }));
    effects.push(...resolveProduct({ registry, product: addon, quantity }).effects);
  }
  return effects;
}

export function legacyProductRef({ id, interval }: { id: string; interval: "month" | "year" }): DefinitionRef {
  return { id: `${id}-${id === "free" || interval === "month" ? "monthly" : "yearly"}`, revision: 1 };
}

export function combineEntitlements({ registry, effects }: { registry: CatalogRegistry; effects: ResolvedPackageEffect[] }): CombinedEntitlement[] {
  return combineGrantedEntitlements({ registry, effects: normalizePackageEntitlements({ registry, effects }) });
}

export function normalizePackageEntitlements({ registry, effects }: { registry: CatalogRegistry; effects: ResolvedPackageEffect[] }): GrantedEntitlementEffect[] {
  const normalized: GrantedEntitlementEffect[] = [];
  for (const resolved of effects) {
    const effect = getCanonicalEffect({ registry, resolved });
    if (effect.kind === "credit_grant") {
      continue;
    }
    const definition = registry.getEntitlement(effect.entitlement);
    normalized.push({ definition: effect.entitlement, mode: effect.kind === "feature" ? "base" : effect.mode, amount: effect.kind === "feature" ? 1 : boundedBigInt({ amount: BigInt(effect.amount) * BigInt(resolved.quantity), maximum: definition.kind === "feature" ? 1 : definition.unit.maximum }) });
  }
  return normalized;
}

export function combineGrantedEntitlements({ registry, effects }: { registry: CatalogRegistry; effects: GrantedEntitlementEffect[] }): CombinedEntitlement[] {
  const groups = new Map<string, EntitlementGroup>();
  for (const effect of effects) {
    const definition = registry.getEntitlement(effect.definition);
    const maximum = definition.kind === "feature" ? 1 : definition.unit.maximum;
    assertIntegerBound({ amount: effect.amount, maximum });
    if (definition.kind === "feature" && effect.amount === 0) {
      continue;
    }
    let group = groups.get(definition.id);
    if (!group) {
      group = { definition, definitions: new Map(), effects: [], maximum };
      groups.set(definition.id, group);
    }
    group.definitions.set(definitionKey(effect.definition), effect.definition);
    group.maximum = Math.min(group.maximum, maximum);
    group.effects.push(effect);
  }
  return Array.from(groups.values(), combinedEntitlement);
}

export function resolveCreditGrants({ registry, effects }: { registry: CatalogRegistry; effects: ResolvedPackageEffect[] }): CombinedCreditGrant[] {
  return effects.flatMap((resolved) => {
    const effect = getCanonicalEffect({ registry, resolved });
    if (effect.kind !== "credit_grant") {
      return [];
    }
    const wallet = registry.getWallet(effect.wallet);
    return [{
      wallet: effect.wallet,
      unit: wallet.unit.id,
      amount: boundedBigInt({ amount: BigInt(effect.amount) * BigInt(resolved.quantity), maximum: wallet.unit.maximum }),
      package: resolved.package,
      effectId: effect.id,
      schedule: effect.schedule,
      eligibility: effect.eligibility,
      expiry: effect.expiry,
    }];
  });
}

function getCanonicalEffect({ registry, resolved }: { registry: CatalogRegistry; resolved: ResolvedPackageEffect }) {
  assertIntegerBound({ amount: resolved.quantity, maximum: Number.MAX_SAFE_INTEGER, minimum: 1 });
  const effect = registry.getPackage(resolved.package).effects.find((entry) => entry.id === resolved.effect.id);
  if (!effect) {
    throw new Error(`catalog_unknown_effect: ${definitionKey(resolved.package)}/${resolved.effect.id}`);
  }
  return effect;
}

function combinedEntitlement({ definition, definitions, effects, maximum }: EntitlementGroup): CombinedEntitlement {
  const common = { id: definition.id, definitions: Array.from(definitions.values()), scope: definition.scope };
  if (definition.kind === "feature") {
    return { ...common, kind: "feature", enabled: true };
  }
  const limit = { ...common, amount: combineGrantAmounts({ effects, maximum }), unit: definition.unit.id };
  return definition.kind === "capacity" ? { ...limit, kind: "capacity" } : { ...limit, kind: "period_quota", period: definition.period };
}

interface EntitlementGroup {
  definition: EntitlementDefinition;
  definitions: Map<string, DefinitionRef>;
  effects: GrantAmount[];
  maximum: number;
}
