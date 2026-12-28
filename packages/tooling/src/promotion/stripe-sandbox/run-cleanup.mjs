/** @aiPurpose Clean only scope-proven original test sessions and subscriptions; retain incomplete outcomes. */
import { readFile } from "node:fs/promises";
import { writePrivateJson, fail } from "./run-evidence.mjs";

async function cleanupOriginalSession({ stripe, browserReceiptPath, runId, accountId, kind, priceId, path }) {
  const cleanup = { schemaVersion: 1, runId, accountId, mode: "test", action: "no_observed_session", completed: true };
  let receipt;
  try {
    receipt = JSON.parse(await readFile(`${browserReceiptPath}.progress.json`, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") {
      cleanup.action = "progress_receipt_unreadable_no_write";
      cleanup.completed = false;
    }
    return saveCleanupReceipt({ path, cleanup });
  }
  if (!hasOriginalReceiptScope({ receipt, runId, accountId, kind, priceId })) {
    cleanup.action = "scope_mismatch_no_write";
    cleanup.completed = false;
    return saveCleanupReceipt({ path, cleanup });
  }
  return cleanupReceiptSession({ stripe, receipt, runId, accountId, kind, priceId, path });
}

async function cleanupReceiptSession({ stripe, receipt, runId, accountId, kind, priceId, path }) {
  const cleanup = { schemaVersion: 1, runId, accountId, mode: "test", action: "no_observed_session", completed: true };
  if (!hasOriginalReceiptScope({ receipt, runId, accountId, kind, priceId })) {
    cleanup.action = "scope_mismatch_no_write";
    cleanup.completed = false;
    return saveCleanupReceipt({ path, cleanup });
  }
  const sessionId = receipt.purchase?.checkoutSessionId;
  const purchaseId = receipt.purchase?.purchaseId;
  if (typeof sessionId !== "string" || !/^cs_test_[A-Za-z0-9]+$/.test(sessionId)
    || typeof purchaseId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(purchaseId)) {
    return saveCleanupReceipt({ path, cleanup });
  }
  cleanup.checkoutSessionId = sessionId;
  const observed = await readOriginalSession({ stripe, sessionId });
  if (!observed) {
    cleanup.action = "provider_cleanup_read_or_write_failed";
    cleanup.completed = false;
    return saveCleanupReceipt({ path, cleanup });
  }
  const { session, lineItems } = observed;
  const expectedMode = kind === "subscription" ? "subscription" : "payment";
  const selectedPrices = lineItems.data.filter((line) => (typeof line.price === "string" ? line.price : line.price?.id) === priceId);
  if (!isSameRunSession({ session, sessionId, purchaseId, expectedMode, selectedPrices })) {
    cleanup.action = "provider_identity_mismatch_no_write";
    cleanup.completed = false;
  } else if (session.status === "open" && session.payment_status === "unpaid") {
    await expireOriginalSession({ stripe, sessionId, cleanup });
  } else if (session.status === "expired") {
    cleanup.action = "already_expired";
  } else if (session.status === "complete" && session.payment_status === "paid") {
    if (kind === "subscription") {
      await cancelOriginalSessionSubscription({ stripe, session, priceId, cleanup });
    } else {
      cleanup.action = "paid_one_time_no_subscription";
    }
  } else {
    cleanup.action = "provider_state_requires_review_no_write";
    cleanup.completed = false;
  }
  return saveCleanupReceipt({ path, cleanup });
}

function hasOriginalReceiptScope({ receipt, runId, accountId, kind, priceId }) {
  return receipt.runId === runId && receipt.accountId === accountId && receipt.mode === "test"
    && receipt.product?.kind === kind && receipt.product.priceId === priceId;
}

async function readOriginalSession({ stripe, sessionId }) {
  try {
    const [session, lineItems] = await Promise.all([
      stripe.checkout.sessions.retrieve(sessionId),
      stripe.checkout.sessions.listLineItems(sessionId, { limit: 100 }),
    ]);
    return { session, lineItems };
  } catch {
    return null;
  }
}

function isSameRunSession({ session, sessionId, purchaseId, expectedMode, selectedPrices }) {
  return session.id === sessionId && !session.livemode && session.mode === expectedMode
    && session.client_reference_id === purchaseId && selectedPrices.length === 1 && selectedPrices[0].quantity === 1;
}

async function expireOriginalSession({ stripe, sessionId, cleanup }) {
  try {
    const expired = await stripe.checkout.sessions.expire(sessionId);
    cleanup.action = "expire_same_run_unpaid_session";
    cleanup.completed = expired.id === sessionId && expired.status === "expired" && !expired.livemode;
  } catch {
    cleanup.action = "provider_cleanup_read_or_write_failed";
    cleanup.completed = false;
  }
}

async function cancelOriginalSessionSubscription({ stripe, session, priceId, cleanup }) {
  const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
  if (!subscriptionId) {
    cleanup.action = "paid_subscription_missing_id";
    cleanup.completed = false;
    return;
  }
  try {
    const subscription = await stripe.subscriptions.retrieve(subscriptionId);
    const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
    const subscriptionCustomerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id;
    const matchingItems = subscription.items.data.filter((item) => item.price.id === priceId);
    if (subscription.id !== subscriptionId || subscription.livemode || subscriptionCustomerId !== customerId
      || matchingItems.length !== 1 || matchingItems[0].quantity !== 1) {
      cleanup.action = "subscription_identity_mismatch_no_write";
      cleanup.completed = false;
    } else if (subscription.status === "canceled") {
      cleanup.action = "same_run_subscription_already_canceled";
      cleanup.subscriptionId = subscription.id;
    } else {
      const canceled = await stripe.subscriptions.cancel(subscription.id);
      cleanup.action = "cancel_same_run_session_subscription";
      cleanup.subscriptionId = canceled.id;
      cleanup.subscriptionStatus = canceled.status;
      cleanup.completed = canceled.id === subscription.id && canceled.status === "canceled" && !canceled.livemode;
    }
  } catch {
    cleanup.action = "provider_cleanup_read_or_write_failed";
    cleanup.completed = false;
  }
}

async function saveCleanupReceipt({ path, cleanup }) {
  await writePrivateJson({ path, value: cleanup });
  return cleanup;
}

/** @aiUsage Finalize once per state object; record errors and refuse provider writes when original ownership is unproved. */
export async function attemptProviderCleanup({ state, stripe, browserReceiptPath, runId, accountId, kind, priceId, path }) {
  if (state.attempted) {
    return;
  }
  state.attempted = true;
  try {
    const cleanup = await cleanupOriginalSession({ stripe, browserReceiptPath, runId, accountId, kind, priceId, path });
    if (process.env.PROMOTION_STRIPE_SANDBOX_LIMITS === "1") {
      const extra = await cleanupLimitsSessions({ stripe, browserReceiptPath, runId, accountId, kind, priceId, path });
      cleanup.completed = cleanup.completed && extra.every((value) => value.completed);
    }
    if (!cleanup.completed) {
      state.error = Object.assign(new Error("provider_cleanup_incomplete"), { code: "provider_cleanup_incomplete" });
    }
  } catch (error) {
    state.error = error;
  }
}

async function cleanupLimitsSessions({ stripe, browserReceiptPath, runId, accountId, kind, priceId, path }) {
  let record;
  try {
    record = JSON.parse(await readFile(browserReceiptPath + ".limits.json", "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") {
      return [];
    }
    throw error;
  }
  assertLimitsInventory({ record, runId, accountId, kind, priceId });
  const results = [];
  for (const [index, owned] of record.purchases.entries()) {
    const purchase = owned.purchase;
    if (!/^cs_test_[A-Za-z0-9]+$/.test(purchase?.checkoutSessionId ?? "") || !/^[A-Za-z0-9_-]{1,128}$/.test(purchase?.purchaseId ?? "")) {
      fail({ code: "limits_cleanup_purchase_identity_invalid" });
    }
    results.push(await cleanupReceiptSession({ stripe, receipt: { ...record, purchase }, runId, accountId, kind, priceId,
      path: path.replace(/\.json$/, ".limits-" + index + ".json") }));
  }
  return results;
}

function assertLimitsInventory({ record, runId, accountId, kind, priceId }) {
  if (record.runId !== runId || record.accountId !== accountId || record.mode !== "test" || kind !== "one_time"
    || record.product?.kind !== kind || record.product.priceId !== priceId || !Array.isArray(record.purchases)
    || record.purchases.length > 3 || new Set(record.purchases.map((value) => value.purchase?.purchaseId)).size !== record.purchases.length
    || new Set(record.purchases.map((value) => value.purchase?.checkoutSessionId)).size !== record.purchases.length) {
    fail({ code: "limits_cleanup_inventory_invalid" });
  }
}
