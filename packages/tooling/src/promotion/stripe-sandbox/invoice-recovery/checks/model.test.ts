/** @aiPurpose Check supported finite plans and HMAC P3 discrimination without remote or native runtime effects. */
import { expect, test } from "vitest";
import { renewalFixture } from "../../subscription-renewal/fixtures";
import { planSandboxInvoiceRecovery, assertSandboxRecoveryPlan, assertSandboxRecoveryRetry } from "../plan";
import { signSandboxRenewalEnvelope, readSandboxRenewalEnvelope } from "../../subscription-renewal/overlay";
import type { SandboxNativeRecoveryInput } from "../native";

test.each(["decline", "authentication"] as const)("%s has one original third boundary and a supported attachable token", (experiment) => {
  const { scope, evidence: accepted } = renewalFixture();
  const plan = planSandboxInvoiceRecovery({ scope, accepted, experiment, preparedAt: Date.now() });
  expect(plan.boundary).toBe(accepted.lines[0].period.end);
  expect(plan.secondInvoiceId).toBe(accepted.invoice.id);
  expect(plan.failureToken).toBe(experiment === "decline" ? "tok_visa_chargeCustomerFail" : "tok_threeDSecure2Required");
  expect(plan.recoveryToken).toBe("tok_visa");
  assertSandboxRecoveryPlan({ plan, scope, accepted });
  plan.scope.customerId = "cus_foreign";
  expect(() => assertSandboxRecoveryPlan({ plan, scope, accepted })).toThrow();
});

test.each([-1, 23 * 3600_000, 24 * 3600_000])("mutation refuses elapsed %s milliseconds without rotating the original key", (elapsed) => {
  expect(() => assertSandboxRecoveryRetry({ preparedAt: 1_000_000, now: 1_000_000 + elapsed })).toThrow("original_key_window_elapsed");
});

test("last millisecond within23h is reusable", () => {
  expect(() => assertSandboxRecoveryRetry({ preparedAt: 1, now: 23 * 3600_000 })).not.toThrow();
});

test.each(["active", "population", "cash"])("P2 %s proof is never weakened to admit the P3 plan", (kind) => {
  const { scope, evidence: accepted } = renewalFixture();
  if (kind === "active") {
    accepted.origin.subscription.status = "past_due";
  }
  if (kind === "population") {
    accepted.origin.subscriptions.push(structuredClone(accepted.origin.subscription));
  }
  if (kind === "cash") {
    accepted.renewalCash.cashPaidMinor = 0;
  }
  expect(() => planSandboxInvoiceRecovery({ scope, accepted, experiment: "decline", preparedAt: Date.now() })).toThrow();
});

test("P3 uses the existing HMAC envelope and rejects changed scope, kind and caller time", async () => {
  const { scope, evidence: accepted } = renewalFixture();
  const plan = planSandboxInvoiceRecovery({ scope, accepted, experiment: "decline", preparedAt: Date.now() });
  const authority = { runId: scope.runId, accountId: scope.accountId, capability: "a".repeat(64) };
  const input: SandboxNativeRecoveryInput = { kind: "invoice_recovery", stage: "unsettled", thirdInvoiceId: "in_third", plan,
    original: { scope, advance: accepted.advance, renewalInvoiceId: accepted.invoice.id,
      enrollmentId: "enrollment", campaignId: "campaign", campaignRevision: 1, ruleKey: "rebate", referrerUserId: "referrer", referrerWorkspaceId: "referrer-team" } };
  const body = await signSandboxRenewalEnvelope({ input, authority });
  expect(await readSandboxRenewalEnvelope({ body, authority })).toEqual(input);
  await expect(readSandboxRenewalEnvelope({ body: body.replaceAll("in_third", "in_other"), authority })).rejects.toThrow("envelope_signature");
  const changed = structuredClone(input);
  changed.plan.scope.customerId = "cus_other";
  await expect(signSandboxRenewalEnvelope({ input: changed, authority })).rejects.toThrow("recovery_envelope_scope");
  await expect(signSandboxRenewalEnvelope({ input: { ...input, now: 1 } as SandboxNativeRecoveryInput, authority })).rejects.toThrow("recovery_envelope_shape");
});
