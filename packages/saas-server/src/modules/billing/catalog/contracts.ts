export interface DefinitionRef {
  id: string;
  revision: number;
}

export interface ResourceRef {
  kind: string;
  id: string;
}

export interface BillingTarget {
  workspaceId: string;
  resource?: ResourceRef;
}

export type DefinitionScope = { kind: "workspace" } | { kind: "resource"; resourceType: string };

export interface IntegerUnit {
  id: string;
  maximum: number;
}

interface Definition extends DefinitionRef {
  name: string;
}

export interface PeriodRule {
  interval: "day" | "month" | "year";
  anchor: "calendar_utc" | "subscription_start";
}

export type EntitlementDefinition = Definition & { scope: DefinitionScope } & (
  | { kind: "feature"; combination: "union" }
  | { kind: "capacity"; unit: IntegerUnit; combination: "max_base_plus_sum" }
  | { kind: "period_quota"; unit: IntegerUnit; period: PeriodRule; combination: "max_base_plus_sum" }
);

export interface WalletDefinition extends Definition {
  kind: "credit_wallet";
  scope: DefinitionScope;
  unit: IntegerUnit;
  consumption: "earliest_expiry_first";
}

export type GrantSchedule = { kind: "payment_once" } | {
  kind: "recurring";
  interval: "month" | "year";
  anchor: "subscription_start";
};

export type GrantExpiry = { kind: "never" } | { kind: "grant_period_end" } | {
  kind: "after_days";
  days: number;
};

export type PackageEffect = { id: string } & (
  | { kind: "feature"; entitlement: DefinitionRef; validity: "subscription_access" | "grant_window" }
  | { kind: "capacity" | "period_quota"; entitlement: DefinitionRef; mode: "base" | "add"; amount: number; validity: "subscription_access" | "grant_window" }
  | { kind: "credit_grant"; wallet: DefinitionRef; amount: number; schedule: GrantSchedule; eligibility: "paid_coverage" | "explicit_grant"; expiry: GrantExpiry }
);

export interface PackageDefinition extends Definition {
  kind: "package";
  effects: PackageEffect[];
}

export interface ProductDefinition extends Definition {
  kind: "subscription" | "one_time";
  price: { amountMinor: number; currency: string; interval?: "month" | "year" };
  packages: DefinitionRef[];
  meters: DefinitionRef[];
  maximumQuantity: number;
  trialDays?: number;
}

export type PricingStrategy = { kind: "flat"; amount: number } | {
  kind: "per_unit";
  amount: number;
} | { kind: "block"; amount: number; size: number };

export type MeterDebit = {
  kind: "credit";
  wallet: DefinitionRef;
  strategy: PricingStrategy;
} | {
  kind: "period_quota";
  entitlement: DefinitionRef;
  strategy: PricingStrategy;
};

export interface MeterDefinition extends Definition {
  kind: "meter";
  scope: DefinitionScope;
  usageUnit: IntegerUnit;
  debits: MeterDebit[];
  requiredFeatures: DefinitionRef[];
}

export interface CatalogRelease {
  schemaVersion: 1;
  entitlements: EntitlementDefinition[];
  wallets: WalletDefinition[];
  packages: PackageDefinition[];
  products: ProductDefinition[];
  meters: MeterDefinition[];
}

export interface SaleSelection {
  id: string;
  product: DefinitionRef;
}

export interface CatalogDocument extends CatalogRelease {
  sales: SaleSelection[];
}

export interface CatalogManifest {
  schemaVersion: 1;
  releases: { id: string; definitions: string[] }[];
  sales: SaleSelection[];
}

export interface CatalogSources {
  manifest: CatalogManifest;
  sources: Record<string, unknown>;
}

export interface GrantAmount {
  mode: "base" | "add";
  amount: number;
}

export interface GrantedEntitlementEffect extends GrantAmount {
  definition: DefinitionRef;
}

export interface ResolvedPackageEffect {
  package: DefinitionRef;
  effect: PackageEffect;
  quantity: number;
}

export interface UsageQuote {
  meter: DefinitionRef;
  usage: number;
  usageUnit: string;
  charges: QuotedCharge[];
  requiredFeatures: DefinitionRef[];
}

export type QuotedCharge = {
  kind: "credit";
  definition: DefinitionRef;
  unit: string;
  amount: number;
} | {
  kind: "period_quota";
  definition: DefinitionRef;
  unit: string;
  amount: number;
  period: PeriodRule;
};

export type CombinedEntitlement = {
  id: string;
  definitions: DefinitionRef[];
  scope: DefinitionScope;
} & (
  | { kind: "feature"; enabled: true }
  | { kind: "capacity"; amount: number; unit: string }
  | { kind: "period_quota"; amount: number; unit: string; period: PeriodRule }
);

export interface CombinedCreditGrant {
  wallet: DefinitionRef;
  unit: string;
  amount: number;
  package: DefinitionRef;
  effectId: string;
  schedule: GrantSchedule;
  eligibility: "paid_coverage" | "explicit_grant";
  expiry: GrantExpiry;
}
