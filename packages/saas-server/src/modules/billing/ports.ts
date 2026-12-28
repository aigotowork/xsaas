/** @aiPurpose Required application capabilities; Billing never selects a live principal or provider. */
import type { BillingTarget } from "./catalog/contracts";
import type { AuthorizedBillingTarget, BillingAccessIntent } from "./access/contracts";
import type { CheckoutProvider, ProviderScopeConfiguration, Purchase } from "./commerce/contracts";
import type { CheckoutRecoveryProvider } from "./commerce/recovery/contracts";
import type { CheckoutDiscountContext, CheckoutDiscountService } from "@xsaas/saas-server/modules/promotion/discounts/checkout/index.ts";

export interface BillingAccess {
  authorize(input: { target: BillingTarget; intent: BillingAccessIntent }): Promise<AuthorizedBillingTarget>;
  isBearer(): boolean;
}

export interface BillingCheckoutDependencies {
  discounts: CheckoutDiscountService;
  resolveActor(input: { actorId: string }): Promise<Pick<CheckoutDiscountContext, "actor" | "registeredAt">>;
  createProvider(): Promise<CheckoutProvider>;
  ensureCustomer(input: { workspaceId: string }): Promise<string | undefined>;
  availability(): Promise<{ requested: boolean; enabled: boolean }>;
  configuredScope: ProviderScopeConfiguration;
  /** Explicitly injected providers may exercise requested checkout without live configuration. */
  injectedProvider: boolean;
  bindAnalytics(input: { purchaseId: string; contextId: string | null }): Promise<void>;
  recordAnalytics(input: { purchase: Purchase; occurredAt: number }): Promise<void>;
}

export interface BillingRecoveryDependencies {
  createProvider(): Promise<CheckoutRecoveryProvider>;
}

export interface BillingTeamDependencies {
  authorize(input: { teamId: string }): Promise<unknown>;
  readSubscription(input: { teamId: string }): Promise<{
    planId: string; plan: { name: string }; status: string | null; interval: string | null;
    addons: Record<string, number>; planExpiresAt: Date | null; cancelAtPeriodEnd: boolean; needsPaymentAction: boolean;
  }>;
}
