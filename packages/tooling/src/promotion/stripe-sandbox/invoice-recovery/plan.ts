/** @aiPurpose Bound a third-invoice experiment to one accepted P2 subscription and immutable provider commands. */
import { assertSandboxRenewalProvider, type SandboxSubscriptionScope, type SandboxRenewalProviderEvidence } from "../subscription-renewal/evidence";
import { CHECKOUT_PROVIDER_RETRY_HORIZON_MS } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";

const TEST_TOKENS = { decline: "tok_visa_chargeCustomerFail", authentication: "tok_threeDSecure2Required", recovery: "tok_visa" };

/** @aiUsage Preserve the accepted P2 evidence; each experiment needs a distinct run and never replaces its original invoice. */
export function planSandboxInvoiceRecovery({ scope, accepted, experiment, preparedAt }: {
  scope: SandboxSubscriptionScope; accepted: SandboxRenewalProviderEvidence; experiment: SandboxRecoveryExperiment; preparedAt: number;
}): SandboxRecoveryPlan {
  assertSandboxRenewalProvider({ scope, evidence: accepted });
  check(scope.interval === "month" && Object.hasOwn(TEST_TOKENS, experiment) && experiment !== ("recovery" as string)
    && Number.isSafeInteger(preparedAt) && preparedAt > 0, "plan");
  const boundary = accepted.lines[0].period.end;
  check(boundary > accepted.clock.frozen_time, "third_boundary");
  return { schemaVersion: 1, scope: structuredClone(scope), experiment, preparedAt,
    secondInvoiceId: accepted.invoice.id, clockId: accepted.clock.id, boundary,
    failureToken: TEST_TOKENS[experiment], recoveryToken: TEST_TOKENS.recovery,
    keyPrefix: "promotion-sandbox:" + scope.runId + ":" + scope.purchaseId + ":p3:" + experiment };
}

/** @aiUsage A saved command may only be retried within the original provider horizon; observation remains allowed afterwards. */
export function assertSandboxRecoveryRetry({ preparedAt, now }: { preparedAt: number; now: number }): void {
  check(Number.isSafeInteger(preparedAt) && Number.isSafeInteger(now) && now >= preparedAt
    && now - preparedAt < CHECKOUT_PROVIDER_RETRY_HORIZON_MS, "original_key_window_elapsed");
}

/** @aiUsage Reject drift in persisted commands before any provider effect. */
export function assertSandboxRecoveryPlan({ plan, scope, accepted }: {
  plan: SandboxRecoveryPlan; scope: SandboxSubscriptionScope; accepted: SandboxRenewalProviderEvidence;
}): void {
  const expected = planSandboxInvoiceRecovery({ scope, accepted, experiment: plan.experiment, preparedAt: plan.preparedAt });
  check(JSON.stringify(plan) === JSON.stringify(expected), "saved_plan_changed");
}

function check(condition: unknown, code: string): asserts condition {
  if (!condition) {
    throw new Error("sandbox_invoice_recovery:" + code);
  }
}

export type SandboxRecoveryExperiment = "decline" | "authentication";
export interface SandboxRecoveryPlan {
  schemaVersion: 1; scope: SandboxSubscriptionScope; experiment: SandboxRecoveryExperiment; preparedAt: number;
  secondInvoiceId: string; clockId: string; boundary: number; failureToken: string; recoveryToken: string; keyPrefix: string;
}
