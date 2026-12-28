/** @aiPurpose Carry explicit persistence, catalog and external capabilities through native Billing operations. */
import "server-only";
import type { CatalogRegistry } from "../catalog/registry";
import type { StripeCommerceProjection } from "@xsaas/saas-server/modules/analytics/producers/commerce/index.ts";
import type { ProductDefinition } from "../catalog/contracts";
import type { PaymentBinding } from "./contracts";
import type { BillingCheckoutDependencies, BillingRecoveryDependencies } from "../ports";
import type { BillingCommerceRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import { targetFields } from "../ledger/values";

export { targetFields as targetColumns };

export interface CommerceRuntime {
  repo: BillingCommerceRepo;
  registry: CatalogRegistry;
  bindings: readonly PaymentBinding[];
  now: number;
  checkout: BillingCheckoutDependencies;
  recovery: BillingRecoveryDependencies;
  resolveLegacyProduct(input: { priceId: string; interval: "month" | "year" }): ProductDefinition | null;
}

export interface StripeCommerceRuntime extends CommerceRuntime { projection: StripeCommerceProjection }
