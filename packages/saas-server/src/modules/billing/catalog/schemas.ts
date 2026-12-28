import { z } from "../../../contracts/validation.ts";
import type { CatalogManifest, GrantExpiry, GrantSchedule, IntegerUnit, MeterDebit, PeriodRule, ResourceRef, SaleSelection } from "./contracts.ts";

const MAX_DEFINITIONS = 10_000;
const MAX_EFFECTS = 100;
const MAX_QUANTITY = 1_000_000;
const MAX_DAYS = 36_500;
const MAX_INTEGER = Number.MAX_SAFE_INTEGER;

const identifier = z.string().min(1).max(128).regex(/^[a-z0-9][a-z0-9._-]*$/);
const name = z.string().min(1).max(200);
const integer = z.number().int().min(0).max(MAX_INTEGER);
const positiveInteger = integer.min(1);
const quantity = positiveInteger.max(MAX_QUANTITY);
const days = positiveInteger.max(MAX_DAYS);
const definition = { id: identifier, revision: positiveInteger, name };

export const definitionRefSchema = z.strictObject({ id: identifier, revision: positiveInteger });
const resourceRef = z.strictObject({
  kind: identifier,
  id: z.string().min(1).max(128),
}) satisfies z.ZodType<ResourceRef, unknown>;
export const billingTargetSchema = z.strictObject({
  workspaceId: z.string().min(1).max(128),
  resource: resourceRef.optional(),
});

const scope = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("workspace") }),
  z.strictObject({ kind: z.literal("resource"), resourceType: identifier }),
]);
const unit = z.strictObject({ id: identifier, maximum: positiveInteger }) satisfies z.ZodType<IntegerUnit, unknown>;
const period = z.strictObject({
  interval: z.enum(["day", "month", "year"]),
  anchor: z.enum(["calendar_utc", "subscription_start"]),
}) satisfies z.ZodType<PeriodRule, unknown>;
const refs = z.array(definitionRefSchema).max(MAX_EFFECTS);

const entitlementDefinitionSchema = z.discriminatedUnion("kind", [
  z.strictObject({ ...definition, scope, kind: z.literal("feature"), combination: z.literal("union") }),
  z.strictObject({ ...definition, scope, kind: z.literal("capacity"), unit, combination: z.literal("max_base_plus_sum") }),
  z.strictObject({ ...definition, scope, kind: z.literal("period_quota"), unit, period, combination: z.literal("max_base_plus_sum") }),
]);

const walletDefinitionSchema = z.strictObject({
  ...definition,
  kind: z.literal("credit_wallet"),
  scope,
  unit,
  consumption: z.literal("earliest_expiry_first"),
});

const schedule = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("payment_once") }),
  z.strictObject({ kind: z.literal("recurring"), interval: z.enum(["month", "year"]), anchor: z.literal("subscription_start") }),
]) satisfies z.ZodType<GrantSchedule, unknown>;
const expiry = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("never") }),
  z.strictObject({ kind: z.literal("grant_period_end") }),
  z.strictObject({ kind: z.literal("after_days"), days }),
]) satisfies z.ZodType<GrantExpiry, unknown>;
const validity = z.enum(["subscription_access", "grant_window"]);
const limitEffect = { id: identifier, entitlement: definitionRefSchema, mode: z.enum(["base", "add"]), amount: integer, validity };

const packageEffectSchema = z.discriminatedUnion("kind", [
  z.strictObject({ id: identifier, kind: z.literal("feature"), entitlement: definitionRefSchema, validity }),
  z.strictObject({ ...limitEffect, kind: z.literal("capacity") }),
  z.strictObject({ ...limitEffect, kind: z.literal("period_quota") }),
  z.strictObject({
    id: identifier,
    kind: z.literal("credit_grant"),
    wallet: definitionRefSchema,
    amount: positiveInteger,
    schedule,
    eligibility: z.enum(["paid_coverage", "explicit_grant"]),
    expiry,
  }),
]);

const packageDefinitionSchema = z.strictObject({
  ...definition,
  kind: z.literal("package"),
  effects: z.array(packageEffectSchema).min(1).max(MAX_EFFECTS),
});

const productDefinitionSchema = z.strictObject({
  ...definition,
  kind: z.enum(["subscription", "one_time"]),
  price: z.strictObject({
    amountMinor: integer,
    currency: z.string().length(3).regex(/^[a-z]{3}$/),
    interval: z.enum(["month", "year"]).optional(),
  }),
  packages: refs.min(1),
  meters: refs,
  maximumQuantity: quantity,
  trialDays: days.optional(),
});

const pricingStrategy = z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("flat"), amount: integer }),
    z.strictObject({ kind: z.literal("per_unit"), amount: integer }),
    z.strictObject({ kind: z.literal("block"), amount: integer, size: positiveInteger }),
  ]);

const meterDebit = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("credit"), wallet: definitionRefSchema, strategy: pricingStrategy }),
  z.strictObject({ kind: z.literal("period_quota"), entitlement: definitionRefSchema, strategy: pricingStrategy }),
]) satisfies z.ZodType<MeterDebit, unknown>;

const meterDefinitionSchema = z.strictObject({
  ...definition,
  kind: z.literal("meter"),
  scope,
  usageUnit: unit,
  debits: z.array(meterDebit).max(MAX_EFFECTS),
  requiredFeatures: refs,
});

export const catalogReleaseSchema = z.strictObject({
  schemaVersion: z.literal(1),
  entitlements: z.array(entitlementDefinitionSchema).max(MAX_DEFINITIONS),
  wallets: z.array(walletDefinitionSchema).max(MAX_DEFINITIONS),
  packages: z.array(packageDefinitionSchema).max(MAX_DEFINITIONS),
  products: z.array(productDefinitionSchema).max(MAX_DEFINITIONS),
  meters: z.array(meterDefinitionSchema).max(MAX_DEFINITIONS),
});

const sale = z.strictObject({ id: identifier, product: definitionRefSchema }) satisfies z.ZodType<SaleSelection, unknown>;
const sales = z.array(sale).max(MAX_DEFINITIONS);

export const catalogDocumentSchema = z.strictObject({ ...catalogReleaseSchema.shape, sales });
export const catalogManifestSchema = z.strictObject({
  schemaVersion: z.literal(1),
  releases: z.array(z.strictObject({ id: identifier, definitions: z.array(z.string().max(300).regex(/^(entitlements|wallets|packages|products|meters)\/[a-z0-9][a-z0-9._-]*\/[1-9][0-9]*\.json$/)).max(MAX_DEFINITIONS) })).min(1).max(MAX_DEFINITIONS),
  sales,
}) satisfies z.ZodType<CatalogManifest, unknown>;
