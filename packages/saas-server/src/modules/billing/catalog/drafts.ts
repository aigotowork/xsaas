import type { CatalogDocument, CatalogRelease, DefinitionRef, EntitlementDefinition, MeterDefinition, PackageDefinition, ProductDefinition, WalletDefinition } from "./contracts.ts";
import { createCatalogRegistry, sourcesFromRelease, type CatalogRegistry } from "./registry.ts";
import { catalogReleaseSchema } from "./schemas.ts";

const DRAFT_UNIT_MAXIMUM = 1_000_000;

type DraftKind = EntitlementDefinition["kind"] | WalletDefinition["kind"] | PackageDefinition["kind"] | ProductDefinition["kind"] | MeterDefinition["kind"];
type Collection = "entitlements" | "wallets" | "packages" | "products" | "meters";

type CatalogDraftValidation = { success: true; draft: CatalogRelease } | { success: false; issues: string[] };

export function validateCatalogDraft({ draft, registry }: { draft: unknown; registry: CatalogRegistry }): CatalogDraftValidation {
  const parsed = catalogReleaseSchema.safeParse(draft);
  if (!parsed.success) {
    return { success: false, issues: parsed.error.issues.map((issue) => `${(issue.path.length ? issue.path.join(".") : null) ?? "catalog"}: ${issue.message}`) };
  }
  try {
    createCatalogRegistry(mergeDraft({ current: registry.document, draft: parsed.data }));
    return { success: true, draft: parsed.data };
  } catch (error) {
    return { success: false, issues: [error instanceof Error ? error.message : "catalog_invalid_draft"] };
  }
}

export function exportCatalogDraft(input: { draft: unknown; registry: CatalogRegistry }): string {
  const result = validateCatalogDraft(input);
  if (!result.success) {
    throw new Error(result.issues.join("\n"));
  }
  return `${JSON.stringify(result.draft, null, 2)}\n`;
}

export function exportCatalogDraftFiles(input: { draft: unknown; registry: CatalogRegistry }): { path: string; json: string }[] {
  const result = validateCatalogDraft(input);
  if (!result.success) {
    throw new Error(result.issues.join("\n"));
  }
  return Object.entries(sourcesFromRelease(result.draft)).map(([path, definition]) => ({ path: `src/catalog/${path}`, json: `${JSON.stringify(definition, null, 2)}\n` }));
}

export function cloneCatalogDraft({ collection, ref, registry }: { collection: Collection; ref: DefinitionRef; registry: CatalogRegistry }): CatalogRelease {
  const definition = registry.document[collection].find((entry) => entry.id === ref.id && entry.revision === ref.revision);
  if (!definition) {
    throw new Error(`catalog_unknown_definition: ${collection}/${ref.id}@${ref.revision}`);
  }
  const revision = Math.max(...registry.document[collection].filter((entry) => entry.id === ref.id).map((entry) => entry.revision)) + 1;
  const draft = emptyDraft();
  // Collection selects the matching definition union; the original remains frozen.
  (draft[collection] as DefinitionRef[]).push({ ...structuredClone(definition), revision });
  return draft;
}

export function createCatalogDraft({ kind, id, name, registry }: { kind: DraftKind; id: string; name: string; registry: CatalogRegistry }): CatalogRelease {
  const draft = emptyDraft();
  const base = { id, revision: 1, name };
  const scope = { kind: "workspace" } as const;
  const unit = { id: "count", maximum: DRAFT_UNIT_MAXIMUM };
  const wallet = toRef(registry.document.wallets[0], "select-wallet");
  switch (kind) {
    case "feature":
      draft.entitlements.push({ ...base, scope, kind, combination: "union" });
      break;
    case "capacity":
      draft.entitlements.push({ ...base, scope, kind, unit, combination: "max_base_plus_sum" });
      break;
    case "period_quota":
      draft.entitlements.push({ ...base, scope, kind, unit, period: { interval: "month", anchor: "calendar_utc" }, combination: "max_base_plus_sum" });
      break;
    case "credit_wallet":
      draft.wallets.push({ ...base, scope, kind, unit, consumption: "earliest_expiry_first" });
      break;
    case "package":
      draft.packages.push({ ...base, kind, effects: [{ id: "credit-grant", kind: "credit_grant", wallet, amount: 1, schedule: { kind: "payment_once" }, eligibility: "explicit_grant", expiry: { kind: "never" } }] });
      break;
    case "subscription":
    case "one_time": {
      const compatiblePackage = registry.document.packages.find((entry) => entry.effects.every((effect) => kind === "subscription" || (effect.kind === "credit_grant" ? effect.schedule.kind === "payment_once" : effect.validity === "grant_window")));
      draft.products.push({ ...base, kind, price: { amountMinor: 100, currency: "usd", ...(kind === "subscription" ? { interval: "month" as const } : {}) }, packages: [toRef(compatiblePackage, "select-package")], meters: [], maximumQuantity: 1 });
      break;
    }
    case "meter":
      draft.meters.push({ ...base, kind, scope, usageUnit: { id: "operation", maximum: DRAFT_UNIT_MAXIMUM }, debits: [{ kind: "credit", wallet, strategy: { kind: "per_unit", amount: 1 } }], requiredFeatures: [] });
      break;
    default:
      throw new Error("catalog_unknown_draft_kind");
  }
  return draft;
}

function mergeDraft({ current, draft }: { current: CatalogDocument; draft: CatalogRelease }): CatalogDocument {
  return {
    schemaVersion: 1,
    entitlements: [...current.entitlements, ...draft.entitlements],
    wallets: [...current.wallets, ...draft.wallets],
    packages: [...current.packages, ...draft.packages],
    products: [...current.products, ...draft.products],
    meters: [...current.meters, ...draft.meters],
    sales: current.sales,
  };
}

function emptyDraft(): CatalogRelease {
  return { schemaVersion: 1, entitlements: [], wallets: [], packages: [], products: [], meters: [] };
}

function toRef(definition: DefinitionRef | undefined, placeholder: string): DefinitionRef {
  return { id: definition?.id ?? placeholder, revision: definition?.revision ?? 1 };
}
