import type { CatalogDocument, CatalogSources, DefinitionRef, EntitlementDefinition, PackageEffect, PricingStrategy } from "../contracts.ts";
import { sourcesFromRelease } from "../registry.ts";

export function ref(id: string): DefinitionRef {
  return { id, revision: 1 };
}

export function fixture(): CatalogDocument {
  return {
    schemaVersion: 1,
    entitlements: [
      { ...ref("export.access"), name: "Export", kind: "feature", scope: { kind: "workspace" }, combination: "union" },
      { ...ref("storage.capacity"), name: "Storage", kind: "capacity", scope: { kind: "workspace" }, unit: { id: "byte", maximum: 10_000 }, combination: "max_base_plus_sum" },
      quota({ id: "messages.monthly", interval: "month" }),
      quota({ id: "messages.daily", interval: "day" }),
    ],
    wallets: [{ ...ref("tokens"), name: "Tokens", kind: "credit_wallet", scope: { kind: "workspace" }, unit: { id: "token", maximum: 1_000_000 }, consumption: "earliest_expiry_first" }],
    packages: [
      { ...ref("base-pack"), name: "Base", kind: "package", effects: [
        { id: "export", kind: "feature", entitlement: ref("export.access"), validity: "subscription_access" },
        limit({ id: "storage", definition: "storage.capacity", kind: "capacity", amount: 100, mode: "base" }),
        limit({ id: "month", definition: "messages.monthly", kind: "period_quota", amount: 100, mode: "base" }),
        { id: "monthly-tokens", kind: "credit_grant", wallet: ref("tokens"), amount: 100, schedule: { kind: "recurring", interval: "month", anchor: "subscription_start" }, eligibility: "paid_coverage", expiry: { kind: "grant_period_end" } },
      ] },
      { ...ref("larger-pack"), name: "Larger", kind: "package", effects: [limit({ id: "storage", definition: "storage.capacity", kind: "capacity", amount: 200, mode: "base" })] },
      { ...ref("addon-pack"), name: "Addon", kind: "package", effects: [
        limit({ id: "storage", definition: "storage.capacity", kind: "capacity", amount: 20, mode: "add" }),
        limit({ id: "month", definition: "messages.monthly", kind: "period_quota", amount: 10, mode: "add" }),
        limit({ id: "day", definition: "messages.daily", kind: "period_quota", amount: 5, mode: "base" }),
        { id: "purchased-tokens", kind: "credit_grant", wallet: ref("tokens"), amount: 25, schedule: { kind: "payment_once" }, eligibility: "paid_coverage", expiry: { kind: "never" } },
      ] },
      { ...ref("one-time-pack"), name: "One time", kind: "package", effects: [
        { id: "purchased-tokens", kind: "credit_grant", wallet: ref("tokens"), amount: 25, schedule: { kind: "payment_once" }, eligibility: "paid_coverage", expiry: { kind: "never" } },
      ] },
    ],
    products: [{ ...ref("service-monthly"), name: "Service", kind: "subscription", price: { amountMinor: 199, currency: "eur", interval: "month" }, packages: [ref("base-pack")], meters: [ref("export.meter")], maximumQuantity: 10 }],
    meters: [meter({ strategy: { kind: "per_unit", amount: 3 } })],
    sales: [{ id: "service", product: ref("service-monthly") }],
  };
}

export function sourcesFor(document: CatalogDocument): CatalogSources {
  const sources = sourcesFromRelease(document);
  return { manifest: { schemaVersion: 1, releases: [{ id: "fixture", definitions: Object.keys(sources) }], sales: document.sales }, sources };
}

export function meter({ strategy }: { strategy: PricingStrategy }) {
  return { ...ref("export.meter"), name: "Export", kind: "meter" as const, scope: { kind: "workspace" as const }, usageUnit: { id: "row", maximum: 10_000 }, debits: [{ kind: "credit" as const, wallet: ref("tokens"), strategy }], requiredFeatures: [ref("export.access")] };
}

function quota({ id, interval }: { id: string; interval: "day" | "month" }): EntitlementDefinition {
  return { ...ref(id), name: id, kind: "period_quota", scope: { kind: "workspace" }, unit: { id: "message", maximum: 1_000 }, period: { interval, anchor: "calendar_utc" }, combination: "max_base_plus_sum" };
}

function limit({ id, definition, kind, amount, mode }: { id: string; definition: string; kind: "capacity" | "period_quota"; amount: number; mode: "base" | "add" }): PackageEffect {
  return { id, kind, entitlement: ref(definition), mode, amount, validity: "subscription_access" };
}
