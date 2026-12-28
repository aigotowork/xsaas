/** @aiPurpose Native Stripe discount resource lifecycle and durable recovery boundaries. */
import type { ProviderScope } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";

import type { PromotionPage } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import type { DefinitionRef } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { CouponTerms, DiscountResource, DiscountResourceFailureCode, DiscountResourceSnapshot, DiscountResourceTerms } from "./model";
import type { DiscountResourcesRepo, DiscountResourceListInput } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
export type { CouponTerms, DiscountResource, DiscountResourceSpecification, DiscountResourceSnapshot, DiscountResourceStatus, DiscountResourceTerms, PromotionCodeRules, PromotionCodeTerms } from "./model";
export type { DiscountResourceListInput } from "@xsaas/saas-server/modules/promotion/repository/index.ts";

export type { DiscountResourceFailureCode } from "./model";
export type DiscountResourceResult<T> = { ok: true; value: T } | { ok: false; error: { code: DiscountResourceFailureCode } };

/** @aiPurpose Authorized server command to prepare immutable rules. @aiUsage revisionId is the caller's fixed campaign/rule revision identity; scope is checked against runtime credentials. */
export interface PrepareDiscountResourceInput {
  scope: ProviderScope;
  revisionId: string;
  requestKey: string;
  terms: DiscountResourceTerms;
}

/** @aiPurpose Staff lifecycle service. @aiUsage Auth belongs to the caller; get/list are durable reads, sync verifies remote state, recover reconciles unknown writes before any retry. */
export interface DiscountResourcesService {
  prepare(input: PrepareDiscountResourceInput): Promise<DiscountResourceResult<DiscountResource>>;
  create(input: PrepareDiscountResourceInput): Promise<DiscountResourceResult<DiscountResource>>;
  get(input: { operationId: string }): Promise<DiscountResource | null>;
  list(input: DiscountResourceListInput): Promise<PromotionPage<DiscountResource>>;
  import(input: PrepareDiscountResourceInput & { providerObjectId: string }): Promise<DiscountResourceResult<DiscountResource>>;
  disable(input: { operationId: string }): Promise<DiscountResourceResult<DiscountResource>>;
  sync(input: { operationId: string }): Promise<DiscountResourceResult<DiscountResource>>;
  recover(input: { operationId: string }): Promise<DiscountResourceResult<DiscountResource>>;
}

/** @aiPurpose Provider port with explicit reconciliation coverage. @aiUsage A bounded incomplete scan cannot prove absence; writes use the persisted key and fixed Coupon identity. */
export interface DiscountResourcesProvider {
  scope: ProviderScope;
  retrieve(input: { kind: DiscountResourceTerms["kind"]; objectId: string }): Promise<DiscountResourceSnapshot | null>;
  find(input: { resource: DiscountResource }): Promise<{ items: DiscountResourceSnapshot[]; complete: boolean }>;
  create(input: { resource: DiscountResource }): Promise<DiscountResourceSnapshot>;
  disable(input: { resource: DiscountResource }): Promise<void>;
}

/** @aiPurpose Dependencies for deterministic lifecycle execution. @aiUsage Production composition supplies D1 and the existing lazy Stripe SDK; tests supply fake ports and clock. */
export interface DiscountResourcesDependencies {
  repo: DiscountResourcesRepo;
  provider: DiscountResourcesProvider;
  now: () => number;
  newId: () => string;
}

/** @aiPurpose Ready local Coupon option for an authorized creation form. @aiUsage Rules are structured; the label describes the numeric discount, and remote validity is rechecked by commands. */
interface DiscountResourceCouponOption {
  operationId: string;
  providerObjectId: string;
  revisionId: string;
  label: string;
  terms: CouponTerms;
}

/** @aiPurpose Exact immutable Catalog-to-Stripe product choice. @aiUsage productId is observed or verified by the existing binding; priceId/ref retain its revision and interval. */
export interface DiscountResourceProductOption {
  label: string;
  productId: string;
  priceId: string;
  productRef: DefinitionRef;
  currency: string;
  amountMinor: number;
  interval: "month" | "year" | null;
  source: "binding" | "legacy";
}

/** @aiPurpose Current authenticated provider context and bounded form choices. @aiUsage Use readonly scope, append coupon pages with nextCursor, and translate warning codes in the surface. */
export interface DiscountResourcesContext {
  scope: ProviderScope;
  products: DiscountResourceProductOption[];
  productsComplete: boolean;
  coupons: PromotionPage<DiscountResourceCouponOption>;
  warnings: { code: "product_limit" | "product_unmapped" | "product_unavailable" | "product_mismatch"; priceId?: string }[];
}
