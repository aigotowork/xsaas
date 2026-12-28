/** @aiPurpose Refund only the original native test payment with one durable immutable command per stage. */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type Stripe from "stripe";
import { canonicalPaymentId, providerId } from "@xsaas/saas-server/modules/billing/commerce/facts/normalize.ts";

const REFUND_PAGE_LIMIT = 100;
const REFUND_MAX_PAGES = 5;
const SAFE_RETRY_MS = 23 * 60 * 60 * 1000;

export async function prepareSandboxRefund({ stripe, scope, stage, commandPath, partialRefundId = null }: {
  stripe: SandboxRefundStripe; scope: SandboxRefundScope; stage: SandboxRefundStage; commandPath: string; partialRefundId?: string | null;
}): Promise<SandboxRefundCommand> {
  try {
    const existing = await readCommand({ commandPath, scope });
    if (existing.stage !== stage || existing.partialRefundId !== partialRefundId) {
      throw new Error("sandbox_refund_command_conflict");
    }
    return existing;
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) {
      throw error;
    }
  }
  const proof = await readOriginalPayment({ stripe, scope });
  const amount = selectRefundAmount({ scope, stage, partialRefundId, proof });
  const command: SandboxRefundCommand = { schemaVersion: 1, scope: { ...scope }, stage, amount, partialRefundId,
    baselineRefundedMinor: proof.charge.amount_refunded, preparedAt: Date.now(),
    idempotencyKey: refundKey({ scope, stage }),
    metadata: { promotionRunId: scope.runId, purchaseId: scope.purchaseId, refundStage: stage } };
  await mkdir(dirname(commandPath), { recursive: true });
  try {
    await writeFile(commandPath, `${JSON.stringify(command, null, 2)}\n`, { encoding: "utf8", mode: 0o600, flag: "wx" });
    return command;
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) {
      throw error;
    }
    const existing = await readCommand({ commandPath, scope });
    if (existing.stage !== stage || existing.amount !== amount || existing.partialRefundId !== partialRefundId
      || existing.baselineRefundedMinor !== command.baselineRefundedMinor) {
      throw new Error("sandbox_refund_command_conflict", { cause: error });
    }
    return existing;
  }
}

/** Unknown outcomes first search the same charge; absence permits only the unchanged command within its safe key window. */
export async function submitSandboxRefund({ stripe, scope, commandPath }: {
  stripe: SandboxRefundStripe; scope: SandboxRefundScope; commandPath: string;
}): Promise<SandboxRefundReceipt> {
  const command = await readCommand({ commandPath, scope });
  const proof = await readOriginalPayment({ stripe, scope });
  const owned = proof.refunds.filter((refund) => refund.metadata?.promotionRunId === scope.runId
    && refund.metadata?.purchaseId === scope.purchaseId && refund.metadata?.refundStage === command.stage);
  if (owned.length > 1) {
    throw new Error("sandbox_refund_ambiguous_original_result");
  }
  const original = owned[0];
  const allowed = new Set([command.partialRefundId, original?.id].filter((id): id is string => Boolean(id)));
  if (proof.refunds.some((refund) => !allowed.has(refund.id))) {
    throw new Error("sandbox_refund_unrelated_refund_present");
  }
  if (original) {
    assertRefund({ refund: original, command });
    if (proof.refunds.some((refund) => refund.status !== "succeeded")
      || proof.refunds.reduce((sum, refund) => sum + refund.amount, 0) !== proof.charge.amount_refunded) {
      throw new Error("sandbox_refund_recovered_total_unproved");
    }
    return { command, refund: original, recovered: true };
  }
  if (proof.charge.amount_refunded !== command.baselineRefundedMinor
    || proof.refunds.reduce((sum, refund) => sum + refund.amount, 0) !== command.baselineRefundedMinor
    || proof.refunds.some((refund) => refund.status !== "succeeded")) {
    throw new Error("sandbox_refund_baseline_changed");
  }
  const age = Date.now() - command.preparedAt;
  if (age < 0 || age >= SAFE_RETRY_MS) {
    throw new Error("sandbox_refund_original_key_window_elapsed");
  }
  // Persisted before this call. A timeout is unresolved; callers must submit this same file again.
  const refund = await stripe.refunds.create({ charge: scope.chargeId, amount: command.amount, metadata: command.metadata },
    { idempotencyKey: command.idempotencyKey });
  assertRefund({ refund, command });
  return { command, refund, recovered: false };
}

/** Provider retrieval proves origin; listener evidence separately proves original forwarding. */
export function verifySandboxRefundEvent({ event, receipt }: { event: Stripe.Event; receipt: SandboxRefundReceipt }): void {
  const { scope } = receipt.command;
  assertRefund({ refund: receipt.refund, command: receipt.command });
  const object = event.data.object;
  if (!event.id.startsWith("evt_") || event.livemode !== false || event.type !== "charge.refunded"
    || object.object !== "charge" || object.id !== scope.chargeId
    || providerId(object.payment_intent) !== scope.paymentIntentId || providerId(object.customer) !== scope.customerId
    || object.currency !== scope.currency || object.amount_captured !== scope.eligibleCashMinor
    || object.amount_refunded !== receipt.command.baselineRefundedMinor + receipt.command.amount
    // Stripe can omit or null this collection; the validated provider receipt and original request still bind the refund.
    // An included collection must corroborate that same refund.
    || (object.refunds && !object.refunds.data.some((refund) => refund.id === receipt.refund.id && refund.status === "succeeded"
      && refund.amount === receipt.command.amount && providerId(refund.charge) === scope.chargeId))
    || event.request?.idempotency_key !== receipt.command.idempotencyKey) {
    throw new Error("sandbox_refund_original_event_unproved");
  }
}

async function readOriginalPayment({ stripe, scope }: { stripe: SandboxRefundStripe; scope: SandboxRefundScope }) {
  assertScope(scope);
  const [account, balance] = await Promise.all([stripe.accounts.retrieve(null), stripe.balance.retrieve()]);
  if (account.id !== scope.accountId || balance.livemode !== false) {
    throw new Error("sandbox_refund_provider_scope_mismatch");
  }
  const [session, intent, charge, event] = await Promise.all([
    stripe.checkout.sessions.retrieve(scope.checkoutSessionId), stripe.paymentIntents.retrieve(scope.paymentIntentId),
    stripe.charges.retrieve(scope.chargeId), stripe.events.retrieve(scope.originalEventId),
  ]);
  assertOriginalSession({ session, scope });
  assertOriginalIntent({ intent, scope });
  assertOriginalCharge({ charge, scope });
  const originalMatches = event.type === "checkout.session.completed" && event.data.object.id === scope.checkoutSessionId
    || event.type === "payment_intent.succeeded" && event.data.object.id === scope.paymentIntentId
    || event.type === "charge.succeeded" && event.data.object.id === scope.chargeId;
  if (event.id !== scope.originalEventId || event.livemode !== false || !originalMatches) {
    throw new Error("sandbox_refund_original_event_mismatch");
  }
  return { charge, refunds: await readRefundHistory({ stripe, scope }) };
}

async function readRefundHistory({ stripe, scope }: { stripe: SandboxRefundStripe; scope: SandboxRefundScope }) {
  const refunds: Stripe.Refund[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < REFUND_MAX_PAGES; page += 1) {
    const list = await stripe.refunds.list({ charge: scope.chargeId, limit: REFUND_PAGE_LIMIT, ...(cursor ? { starting_after: cursor } : {}) });
    for (const refund of list.data) {
      if (providerId(refund.charge) !== scope.chargeId || providerId(refund.payment_intent) !== scope.paymentIntentId
        || refund.currency !== scope.currency || !Number.isSafeInteger(refund.amount) || refund.amount <= 0
        || refunds.some((seen) => seen.id === refund.id)) {
        throw new Error("sandbox_refund_history_mismatch");
      }
      refunds.push(refund);
    }
    if (!list.has_more) {
      return refunds;
    }
    const next = list.data.at(-1)?.id;
    if (!next || next === cursor) {
      throw new Error("sandbox_refund_history_stalled");
    }
    cursor = next;
  }
  throw new Error("sandbox_refund_history_incomplete");
}

function selectRefundAmount({ scope, stage, partialRefundId, proof }: {
  scope: SandboxRefundScope; stage: SandboxRefundStage; partialRefundId: string | null;
  proof: { refunds: Stripe.Refund[]; charge: Stripe.Charge };
}) {
  const prior = partialRefundId ? proof.refunds.find((refund) => refund.id === partialRefundId) : null;
  if (stage === "partial" && (partialRefundId || proof.refunds.length !== 0 || proof.charge.amount_refunded !== 0)) {
    throw new Error("sandbox_refund_partial_baseline_not_clean");
  }
  if (stage === "full") {
    assertOriginalPartialRefund({ scope, prior, proof });
  }
  const amount = stage === "partial" ? Math.floor(scope.eligibleCashMinor / 2) : scope.eligibleCashMinor - (prior?.amount ?? 0);
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount >= scope.eligibleCashMinor) {
    throw new Error("sandbox_refund_positive_partial_and_remainder_required");
  }
  return amount;
}

function assertOriginalPartialRefund({ scope, prior, proof }: {
  scope: SandboxRefundScope; prior: Stripe.Refund | null | undefined; proof: { refunds: Stripe.Refund[]; charge: Stripe.Charge };
}) {
  if (!prior || proof.refunds.length !== 1 || prior.status !== "succeeded"
    || prior.metadata?.promotionRunId !== scope.runId || prior.metadata?.purchaseId !== scope.purchaseId
    || prior.metadata?.refundStage !== "partial" || prior.amount !== Math.floor(scope.eligibleCashMinor / 2)
    || proof.charge.amount_refunded !== prior.amount) {
    throw new Error("sandbox_refund_original_partial_required");
  }
}

function assertOriginalSession({ session, scope }: { session: Stripe.Checkout.Session; scope: SandboxRefundScope }) {
  if (session.id !== scope.checkoutSessionId || session.livemode !== false || session.mode !== "payment"
    || session.client_reference_id !== scope.purchaseId || session.payment_status !== "paid"
    || providerId(session.customer) !== scope.customerId || providerId(session.payment_intent) !== scope.paymentIntentId
    || session.currency !== scope.currency || session.amount_total !== scope.eligibleCashMinor
    || session.total_details?.amount_tax !== 0 || session.total_details.amount_shipping !== 0) {
    throw new Error("sandbox_refund_original_cash_proof_required");
  }
}

function assertOriginalIntent({ intent, scope }: { intent: Stripe.PaymentIntent; scope: SandboxRefundScope }) {
  if (intent.id !== scope.paymentIntentId || intent.livemode !== false || intent.status !== "succeeded"
    || providerId(intent.customer) !== scope.customerId || providerId(intent.latest_charge) !== scope.chargeId
    || intent.currency !== scope.currency || intent.amount_received !== scope.eligibleCashMinor) {
    throw new Error("sandbox_refund_original_cash_proof_required");
  }
}

function assertOriginalCharge({ charge, scope }: { charge: Stripe.Charge; scope: SandboxRefundScope }) {
  if (charge.id !== scope.chargeId || charge.livemode !== false || charge.status !== "succeeded" || !charge.paid || !charge.captured
    || providerId(charge.customer) !== scope.customerId || providerId(charge.payment_intent) !== scope.paymentIntentId
    || charge.currency !== scope.currency || charge.amount !== scope.eligibleCashMinor || charge.amount_captured !== scope.eligibleCashMinor
    || !Number.isSafeInteger(charge.amount_refunded) || charge.amount_refunded < 0 || charge.amount_refunded > charge.amount_captured) {
    throw new Error("sandbox_refund_original_cash_proof_required");
  }
}

async function readCommand({ commandPath, scope }: { commandPath: string; scope: SandboxRefundScope }): Promise<SandboxRefundCommand> {
  const command: SandboxRefundCommand = JSON.parse(await readFile(commandPath, "utf8"));
  assertScope(scope);
  if (command.schemaVersion !== 1 || !command.scope || Object.entries(scope).some(([key, value]) => command.scope[key as keyof SandboxRefundScope] !== value)
    || !["partial", "full"].includes(command.stage) || !Number.isSafeInteger(command.preparedAt)) {
    throw new Error("sandbox_refund_command_invalid");
  }
  assertRefundCommandAmounts({ command, scope });
  if (command.idempotencyKey !== refundKey({ scope, stage: command.stage })
    || command.metadata?.promotionRunId !== scope.runId || command.metadata?.purchaseId !== scope.purchaseId
    || command.metadata?.refundStage !== command.stage) {
    throw new Error("sandbox_refund_command_invalid");
  }
  assertRefundCommandStage({ command, scope });
  return command;
}

function assertRefundCommandAmounts({ command, scope }: { command: SandboxRefundCommand; scope: SandboxRefundScope }) {
  if (!Number.isSafeInteger(command.amount) || command.amount <= 0 || command.amount >= scope.eligibleCashMinor
    || !Number.isSafeInteger(command.baselineRefundedMinor) || command.baselineRefundedMinor < 0
    || command.amount + command.baselineRefundedMinor > scope.eligibleCashMinor) {
    throw new Error("sandbox_refund_command_invalid");
  }
}

function assertRefundCommandStage({ command, scope }: { command: SandboxRefundCommand; scope: SandboxRefundScope }) {
  if ((command.stage === "partial" && (command.partialRefundId !== null || command.baselineRefundedMinor !== 0
      || command.amount !== Math.floor(scope.eligibleCashMinor / 2)))
    || (command.stage === "full" && (!command.partialRefundId?.startsWith("re_")
      || command.baselineRefundedMinor !== Math.floor(scope.eligibleCashMinor / 2)
      || command.amount !== scope.eligibleCashMinor - command.baselineRefundedMinor))) {
    throw new Error("sandbox_refund_command_invalid");
  }
}

function assertRefund({ refund, command }: { refund: Stripe.Refund; command: SandboxRefundCommand }) {
  if (!refund.id.startsWith("re_") || refund.status !== "succeeded" || refund.amount !== command.amount
    || refund.currency !== command.scope.currency || providerId(refund.charge) !== command.scope.chargeId
    || providerId(refund.payment_intent) !== command.scope.paymentIntentId
    || Object.entries(command.metadata).some(([key, value]) => refund.metadata?.[key] !== value)) {
    throw new Error("sandbox_refund_result_unconfirmed");
  }
}

function assertScope(scope: SandboxRefundScope) {
  if (scope.mode !== "test" || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(scope.runId)
    || !/^acct_[A-Za-z0-9]+$/.test(scope.accountId) || !/^cs_test_/.test(scope.checkoutSessionId)
    || !/^pi_/.test(scope.paymentIntentId) || !/^ch_/.test(scope.chargeId) || !/^cus_/.test(scope.customerId)
    || !/^evt_/.test(scope.originalEventId) || !scope.purchaseId || scope.purchaseId.length > 100
    || scope.canonicalPaymentId !== canonicalPaymentId({ scope: { provider: "stripe", accountId: scope.accountId, mode: "test" },
      kind: "payment_intent", id: scope.paymentIntentId })
    || !/^[a-z]{3}$/.test(scope.currency) || !Number.isSafeInteger(scope.eligibleCashMinor) || scope.eligibleCashMinor < 2) {
    throw new Error("sandbox_refund_scope_invalid");
  }
}

function refundKey({ scope, stage }: { scope: SandboxRefundScope; stage: SandboxRefundStage }) {
  return `promotion-sandbox:${scope.runId}:${scope.purchaseId}:refund:${stage}`;
}

export interface SandboxRefundScope {
  runId: string; accountId: string; mode: "test"; purchaseId: string; canonicalPaymentId: string;
  checkoutSessionId: string; paymentIntentId: string; chargeId: string; customerId: string; originalEventId: string;
  currency: string; eligibleCashMinor: number;
}
type SandboxRefundStage = "partial" | "full";
export type SandboxRefundStripe = Pick<Stripe, "accounts" | "balance" | "checkout" | "paymentIntents" | "charges" | "events" | "refunds">;
interface SandboxRefundCommand {
  schemaVersion: 1; scope: SandboxRefundScope; stage: SandboxRefundStage; amount: number; partialRefundId: string | null;
  baselineRefundedMinor: number; preparedAt: number; idempotencyKey: string;
  metadata: { promotionRunId: string; purchaseId: string; refundStage: SandboxRefundStage };
}
export interface SandboxRefundReceipt { command: SandboxRefundCommand; refund: Stripe.Refund; recovered: boolean }
