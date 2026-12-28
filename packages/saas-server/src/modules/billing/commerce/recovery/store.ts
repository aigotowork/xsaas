/** @aiPurpose Load original recovery authority and atomically save links, successful command and audit. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { canonical } from "../../ledger/values";
import { toPurchase } from "../purchase";
import { assertCheckoutLink, readCheckoutAdmission, originalCheckoutReturnUrl, type CheckoutLink } from "../links";
import type { BillingEventWrite } from "../../ledger/contracts";
import { CHECKOUT_PROVIDER_RETRY_HORIZON_MS } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";
import type { CheckoutLinkRecoveryResult, CheckoutRecoveryLocal, CheckoutRecoveryLookup, CheckoutRecoveryRuntime, RecoverCheckoutLinkInput } from "./contracts";


export async function readCheckoutRecoveryState({ input, runtime }: { input: CheckoutRecoveryLookup; runtime: CheckoutRecoveryRuntime }) {

  const row = await runtime.repo.checkout.getPurchase({ purchaseId: input.purchaseId, target: input.target });
  if (!row) {
    return null;
  }
  const purchase = toPurchase(row);
  const returnUrl = originalCheckoutReturnUrl(row);
  const [admission, summary] = await Promise.all([
    readCheckoutAdmission({ runtime, purchase: row }),
    runtime.repo.checkout.paymentSummary({ purchase: row }),
  ]);
  const saved = purchase.checkoutSessionId;
  const admitted = admission?.providerObjectId ?? null;
  const link = recoveryLinkState({ saved, admitted, hasAdmission: Boolean(admission) });
  const count = summary?.count ?? 0;
  const unprocessed = summary?.unprocessed ?? 0;
  const local: CheckoutRecoveryLocal = {
    purchase, admissionId: admission?.admissionId ?? null, admissionSessionId: admitted, link,
    createRetryBefore: purchase.createdAt + CHECKOUT_PROVIDER_RETRY_HORIZON_MS,
    paymentFacts: { phase: count === 0 ? "no_facts" : unprocessed > 0 ? "pending" : "recorded", count, unprocessed }
  };
  return { row, admission, local, returnUrl, paymentIntentId: summary?.paymentIntentId ?? null };
}

export async function readCheckoutLinkCommand({ input, actorId, runtime }: {
  input: RecoverCheckoutLinkInput; actorId: string; runtime: CheckoutRecoveryRuntime;
}): Promise<CheckoutLinkRecoveryResult | null> {

  const receipt = await runtime.repo.checkout.readRecoveryReceipt({ requestKey: canonical([actorId, input.requestKey]) });
  if (!receipt) {
    return null;
  }
  const saved: unknown = JSON.parse(receipt.parameters);
  if (typeof saved !== "object" || saved === null || !("command" in saved) || saved.command !== commandParameters({ input, actorId })) {
    throw new ActionError("billing_request_conflict", "checkout_recovery_request_conflict");
  }
  if (!("admissionId" in saved) || (saved.admissionId !== null && typeof saved.admissionId !== "string")
    || receipt.target.workspaceId !== input.target.workspaceId || receipt.target.resource?.kind !== input.target.resource?.kind
    || receipt.target.resource?.id !== input.target.resource?.id) {
    throw new ActionError("billing_request_conflict", "checkout_recovery_receipt_invalid");
  }
  return { purchaseId: input.purchaseId, sessionId: input.sessionId, admissionId: saved.admissionId, requestKey: input.requestKey, replayed: true };
}

export async function saveCheckoutLinkCommand({ input, actorId, state, link, runtime }: {
  input: RecoverCheckoutLinkInput; actorId: string; state: NonNullable<Awaited<ReturnType<typeof readCheckoutRecoveryState>>>;
  link: CheckoutLink; runtime: CheckoutRecoveryRuntime;
}): Promise<CheckoutLinkRecoveryResult> {
  const { now } = runtime;
  const admissionId = state.admission?.admissionId ?? null;
  assertCheckoutLink({ purchase: state.row, admission: state.admission, link });
  const audit: BillingEventWrite = {
    input: {
      target: input.target, requestKey: input.requestKey, actor: { kind: "user", id: actorId },
      reason: input.reason, correlationId: input.purchaseId
    }, type: "checkout.link_recovered",
    eventId: canonical(["checkout.link_recovered", input.purchaseId, input.sessionId]), now,
    change: { kind: "checkout", action: "link_recovered", purchaseId: input.purchaseId, sessionId: input.sessionId, admissionId }
  };
  try {
    await runtime.repo.checkout.saveRecovery({ target: input.target, requestKey: canonical([actorId, input.requestKey]),
      parameters: canonical({ command: commandParameters({ input, actorId }), admissionId }), purchase: state.row,
      admission: state.admission, link, now, event: audit });
  } catch (error) {
    const winner = await readCheckoutLinkCommand({ input, actorId, runtime });
    if (winner) {
      return winner;
    }
    throw error;
  }
  return { purchaseId: input.purchaseId, sessionId: input.sessionId, admissionId, requestKey: input.requestKey, replayed: false };
}

function commandParameters({ input, actorId }: { input: RecoverCheckoutLinkInput; actorId: string }): string {
  return canonical({ method: "checkout-link-recovery", input, actorId });
}

function recoveryLinkState({ saved, admitted, hasAdmission }: {
  saved: string | null; admitted: string | null; hasAdmission: boolean;
}): CheckoutRecoveryLocal["link"] {
  if (saved && admitted && saved !== admitted) {
    return "conflict";
  }
  if (saved) {
    return admitted || !hasAdmission ? "linked" : "purchase_only";
  }
  return admitted ? "admission_only" : "unlinked";
}
