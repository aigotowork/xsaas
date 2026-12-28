/** @aiPurpose Immutable payment coverage intake and recoverable fulfillment or proven reversal. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { canonical, createBillingLedger } from "../ledger/index";
import { type CommerceRuntime } from "./runtime";
import { toPurchase } from "./purchase";
import { findBindingByPrice, sameRef } from "./bindings";
import { selectPaymentGrants } from "../fulfillment/selector";
import { ensureEffect, executeFulfillment, getFulfillment } from "../fulfillment/service";
import type { PaymentFact, Purchase } from "./contracts";
import type { PaymentResult } from "../fulfillment/contracts";
import type { BillingTarget } from "../catalog/contracts";
import { selectPaymentReversal } from "./facts/summary";

const PAYMENT_RECOVERY_BATCH = 50;

export async function processPaymentFact({ fact, runtime }: { fact: PaymentFact; runtime: CommerceRuntime }): Promise<PaymentResult> {
  const context = runtime;
  const row = await resolvePurchase({ fact, runtime });
  const received = await runtime.repo.payments.intake({ purchaseId: row.id, fact, now: context.now, event: {
    input: { target: toPurchase(row).target, requestKey: `payment:${fact.eventId}:${fact.objectId}`, actor: { kind: "provider", id: fact.accountId }, reason: fact.status, correlationId: row.id },
    type: `payment.${fact.status}`, eventId: `payment:${canonical([fact.provider, fact.accountId, fact.mode, fact.eventId, fact.objectId])}`,
    now: context.now, occurredAt: fact.occurredAt, sourceId: row.id, onlyWhenPreviousChanged: true,
    change: { kind: "payment", action: fact.status, productRef: { id: row.productRef.id, revision: row.productRef.revision }, coverageStart: fact.coverageStart, coverageEnd: fact.coverageEnd },
  } });
  if (!received || received.purchaseId !== row.id || canonical(received.fact) !== canonical(fact)) {
    throw new ActionError("billing_request_conflict", "payment_fact_conflict");
  }
  const coverageFacts = await runtime.repo.payments.listCoverage({ purchaseId: row.id, coverageKey: fact.coverageKey });
  const reversal = selectPaymentReversal({ facts: coverageFacts.map((item) => item.fact) });
  const paid = coverageFacts.find((item) => item.fact.status === "paid");
  const cancelAt = fact.status === "canceled" ? fact.coverageEnd ?? fact.occurredAt : row.cancelAt;
  const purchase = toPurchase(await runtime.repo.payments.projectPurchase({ purchaseId: row.id, fact, cancelAt, now: context.now }));
  if (reversal) {
    if (!reversal.reversal || reversal.reversal.requiresReview) {
      await markProcessed({ factId: received.id, runtime });
      return { status: "blocked", purchaseId: row.id, fact, fulfillments: [] };
    }
    const delivered = await reverseCoverage({ purchaseId: row.id, coverageKey: fact.coverageKey, fact: reversal, runtime });
    await markProcessed({ factId: received.id, runtime });
    return { status: "reversed", purchaseId: row.id, fact, fulfillments: delivered };
  }
  if (fact.status === "canceled") {
    await stopCanceledAccess({ purchaseId: row.id, runtime });
    if (cancelAt !== null && cancelAt > context.now) {
      await runtime.repo.payments.deferFact({ factId: received.id, nextAttemptAt: cancelAt, resetProcessed: true });
    } else {
      await markProcessed({ factId: received.id, runtime });
    }
    return { status: "canceled", purchaseId: row.id, fact, fulfillments: [] };
  }
  if (!paid) {
    await markProcessed({ factId: received.id, runtime });
    return { status: "pending", purchaseId: row.id, fact, fulfillments: [] };
  }
  return fulfillPaidCoverage({ purchase, paidFact: paid.fact, fact, factId: received.id, runtime });
}

async function fulfillPaidCoverage({ purchase, paidFact, fact, factId, runtime }: {
  purchase: Purchase; paidFact: PaymentFact; fact: PaymentFact; factId: string; runtime: CommerceRuntime;
}): Promise<PaymentResult> {
  const context = runtime;
  const result = [];
  try {
    for (const effect of selectPaymentGrants({ purchase, fact: paidFact, registry: context.registry })) {
      const record = await ensureEffect({ effect, runtime });
      result.push(await executeFulfillment({ workspaceId: purchase.target.workspaceId, fulfillmentId: record.id, actorId: effect.actorId,
        reason: "confirmed_payment", requestKey: `payment:${fact.eventId}:${fact.objectId}`, runtime }));
    }
  } catch (error) {
    // The durable paid receipt is the recovery source even when rules are temporarily unavailable.
    if (!(error instanceof Error && error.message.startsWith("catalog_"))) {
      throw error;
    }
    await runtime.repo.payments.deferFact({ factId, nextAttemptAt: context.now + 300_000 });
    return { status: "blocked", purchaseId: purchase.id, fact, fulfillments: result };
  }
  if (purchase.cancelAt !== null && purchase.cancelAt <= context.now) {
    await stopCanceledAccess({ purchaseId: purchase.id, runtime });
  }
  await markProcessed({ factId, runtime });
  return { status: result.some((record) => record.status === "blocked" || record.status === "retry_wait") ? "blocked" : "fulfilled", purchaseId: purchase.id, fact, fulfillments: result };
}

export async function recoverPaidPurchases({ target, runtime }: { target?: BillingTarget; runtime: CommerceRuntime }): Promise<number> {
  const { now } = runtime;
  const rows = await runtime.repo.payments.listDue({ target, now, limit: PAYMENT_RECOVERY_BATCH });
  for (const row of rows) {
    await processPaymentFact({ fact: row, runtime });
  }
  return rows.length;
}

async function markProcessed({ factId, runtime }: { factId: string; runtime: CommerceRuntime }) {
  const { now } = runtime;
  await runtime.repo.payments.markProcessed({ factId, now });
}

async function stopCanceledAccess({ purchaseId, runtime }: { purchaseId: string; runtime: CommerceRuntime }) {
  const context = runtime;
  const purchase = await runtime.repo.checkout.getPurchase({ purchaseId });
  if (!purchase || purchase.cancelAt === null) {
    return;
  }
  await runtime.repo.payments.cancelFutureEffects({ purchaseId, cancelAt: purchase.cancelAt, now: context.now });
  if (purchase.cancelAt > context.now) {
    return;
  }
  const target = toPurchase(purchase).target;
  const ledger = createBillingLedger({ repo: runtime.repo.ledger, now: () => context.now });
  let cursor: string | undefined;
  do {
    const page = await ledger.listGrants({ target, limit: 100, cursor });
    for (const grant of page.items.filter((item) => item.sourceId === purchaseId && item.kind !== "credit")) {
      const result = await ledger.revokeGrant({ target, grantId: grant.grantId, actor: { kind: "system", id: "billing:cancellation" },
        requestKey: `cancel:${purchaseId}:${grant.grantId}`, reason: "subscription_canceled", correlationId: purchaseId });
      if (!result.ok) {
        throw new ActionError(`billing_${result.code}`, result.code);
      }
    }
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
}

async function reverseCoverage({ purchaseId, coverageKey, fact, runtime }: { purchaseId: string; coverageKey: string; fact: PaymentFact; runtime: CommerceRuntime }) {
  const context = runtime;
  const paid = (await runtime.repo.payments.listCoverage({ purchaseId, coverageKey })).find((item) => item.fact.status === "paid");
  const purchase = await runtime.repo.checkout.getPurchase({ purchaseId });
  if (!paid || !purchase) {
    return [];
  }
  const planned = selectPaymentGrants({ purchase: { ...toPurchase(purchase), cancelAt: null }, fact: paid.fact, registry: context.registry });
  const records = [];
  const ledger = createBillingLedger({ repo: runtime.repo.ledger, now: () => context.now });
  for (const effect of planned) {
    const record = await ensureEffect({ effect, runtime });
    // A fulfillment may expand a period quota into several grants. Revoke its exact source key.
    let cursor: string | undefined;
    do {
      const grants = await ledger.listGrants({ target: effect.target, limit: 100, cursor });
      for (const grant of grants.items.filter((item) => item.sourceKey === effect.key)) {
        const result = await ledger.revokeGrant({ target: effect.target, grantId: grant.grantId, actor: { kind: "provider", id: fact.accountId },
          requestKey: `reverse:${record.id}:${grant.grantId}`, reason: "payment_reversed", correlationId: record.id });
        if (!result.ok) {
          throw new ActionError(`billing_${result.code}`, result.code);
        }
      }
      cursor = grants.nextCursor ?? undefined;
    } while (cursor);
    await runtime.repo.payments.cancelEffect({ fulfillmentId: record.id, code: fact.status, now: context.now });
    records.push((await getFulfillment({ workspaceId: effect.target.workspaceId, fulfillmentId: record.id, runtime }))!);
  }
  return records;
}

async function resolvePurchase({ fact, runtime }: { fact: PaymentFact; runtime: CommerceRuntime }) {
  const context = runtime;
  assertFactCoverage(fact);
  const row = await runtime.repo.payments.findPurchase({ fact });
  if (!row || (!fact.checkoutSessionId && (!fact.subscriptionId || !fact.subscriptionItemId))) {
    throw new ActionError("billing_purchase_not_found", "purchase_not_found");
  }
  const binding = findBindingByPrice({ bindings: context.bindings, scope: fact, priceId: fact.priceId });
  const linksMatch = [[row.customerId, fact.customerId], [row.subscriptionId, fact.subscriptionId], [row.subscriptionItemId, fact.subscriptionItemId]]
    .every(([expected, actual]) => expected === null || expected === actual);
  if (!binding || canonical(binding) !== canonical(row.binding) || !sameRef({ first: binding.productRef, second: { id: row.productRef.id, revision: row.productRef.revision } })
    || binding.productId !== fact.productId || fact.quantity !== row.quantity || !linksMatch) {
    throw new ActionError("billing_provider_object_mismatch", "provider_object_mismatch");
  }
  return row;
}

function assertFactCoverage(fact: PaymentFact): void {
  if (!fact.eventId || !fact.objectId || !fact.customerId || !fact.coverageKey
    || ![fact.anchor, fact.coverageStart, fact.occurredAt].every(Number.isSafeInteger)
    || (fact.coverageEnd !== null && (!Number.isSafeInteger(fact.coverageEnd) || fact.coverageEnd <= fact.coverageStart))
    || fact.anchor > fact.coverageStart) {
    throw new ActionError("billing_invalid_coverage", "invalid_coverage");
  }
}
