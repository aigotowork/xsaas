import type { PaymentHistoryState, PaymentHistoryCheckpoint } from "../../model/index";
/** @aiPurpose Resumable personal-buyer history scan with durable receipts before continuation checkpoints. */
import "server-only";
import type Stripe from "stripe";
import { type CommerceRuntime } from "../runtime";
import type { ProviderScope } from "../contracts";
import type { PaymentHistoryProgress } from "./contracts";
import { recordStripeCheckout, recordStripeInvoice } from "./stripe-reader";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";

const HISTORY_RECORDS_PER_CALL = 5;
const MAX_BUYER_CUSTOMERS = 20;

/** @aiPurpose Reconcile first-N payment history. @aiUsage Server recovery calls repeatedly until complete/review; restart refreshes the cutoff. */
export async function syncBuyerHistory({ buyerId, runtime, stripe, scope, restart = false }: {
  buyerId: string; runtime: CommerceRuntime; stripe: Stripe; scope: ProviderScope; restart?: boolean;
}): Promise<PaymentHistoryProgress> {
  const context = runtime;
  const account = await stripe.accounts.retrieve(null);
  if (account.id !== scope.accountId) {
    throw new Error("payment_history_provider_scope_mismatch");
  }
  let history = await runtime.repo.providerFacts.readHistory({ buyerId, scope });
  if (!history || restart) {
    if (!await initializeHistory({ context, buyerId, scope, restart: Boolean(history && restart) })) {
      return { status: "review", completeThrough: null, reviewReason: "personal_workspace_missing" };
    }
    history = await runtime.repo.providerFacts.readHistory({ buyerId, scope });
  }
  if (!history) {
    throw new Error("payment_history_receipt_missing");
  }
  if (history.stage === "complete" || history.stage === "review") {
    return { status: history.stage, completeThrough: history.completeThrough, reviewReason: history.reviewReason };
  }
  const page = await recordHistoryPage({ history, stripe, scope, runtime });
  await runtime.repo.providerFacts.checkpointHistory({ expected: history, checkpoint: nextHistoryCheckpoint({ history, page, now: context.now }) });
  const current = await runtime.repo.providerFacts.readHistory({ buyerId, scope });
  return { status: current?.stage === "complete" ? "complete" : current?.stage === "review" ? "review" : "scanning",
    completeThrough: current?.completeThrough ?? null, reviewReason: current?.reviewReason ?? null };
}

function nextHistoryCheckpoint({ history, page, now }: {
  history: PaymentHistoryState; page: Awaited<ReturnType<typeof recordHistoryPage>>; now: number;
}): PaymentHistoryCheckpoint {
  const { hasMore, cursor, reviewReason } = page;
  if (hasMore && (!cursor || cursor === history.cursor)) {
    throw new Error("payment_history_cursor_stalled");
  }
  const nextCustomer = !hasMore && history.stage === "sessions" ? history.customerIndex + 1 : history.customerIndex;
  const stage = historyContinuationStage({ history, hasMore, reviewReason, nextCustomer });
  return { stage, customerIndex: nextCustomer, cursor: hasMore ? cursor : null,
    completeThrough: stage === "complete" ? history.startedAt : null, reviewReason, updatedAt: now };
}

async function initializeHistory({ context, buyerId, scope, restart }: {
  context: CommerceRuntime; buyerId: string; scope: ProviderScope; restart: boolean;
}): Promise<boolean> {
  const team = await context.repo.providerFacts.findOwnerTeam({ buyerId });
  if (!team) { return false; }
  const purchases = await context.repo.providerFacts.listBuyerCustomers({ workspaceId: team.id, scope, limit: MAX_BUYER_CUSTOMERS + 1 });
  const customerIds = [...new Set([team.stripeCustomerId, ...purchases.map((purchase) => purchase.customerId)].filter((id): id is string => id !== null))].sort();
  const reviewReason = purchases.length > MAX_BUYER_CUSTOMERS || customerIds.length > MAX_BUYER_CUSTOMERS
    ? "customer_history_limit" : purchases.some((purchase) => purchase.customerId === null) ? "unlinked_checkout_history"
      : customerIds.length === 0 ? "customer_identity_unproven" : null;
  const values: PaymentHistoryState = { scope, buyerId, customerIds,
    scanId: createRandomId(),
    customerIndex: 0, stage: reviewReason ? "review" as const : "invoices" as const, cursor: null,
    startedAt: (Math.floor(context.now / 1000) - 1) * 1000, completeThrough: null, reviewReason, updatedAt: context.now };
  await context.repo.providerFacts.initializeHistory({ history: values, restart });
  return true;
}

async function recordHistoryPage({ history, stripe, scope, runtime }: {
  history: PaymentHistoryState; stripe: Stripe; scope: ProviderScope; runtime: CommerceRuntime;
}): Promise<{ hasMore: boolean; cursor: string | null; reviewReason: string | null }> {
  const customer = history.customerIds[history.customerIndex];
  if (!customer) {
    throw new Error("payment_history_customer_missing");
  }
  const params = { customer, created: { lte: Math.floor(history.startedAt / 1000) }, limit: HISTORY_RECORDS_PER_CALL,
    ...(history.cursor ? { starting_after: history.cursor } : {}) };
  const record = { stripe, scope, runtime, eventCreatedAt: history.startedAt };
  return history.stage === "invoices" ? recordInvoiceHistoryPage({ params, record, scanId: history.scanId })
    : recordCheckoutHistoryPage({ params, record, scanId: history.scanId });
}

async function recordInvoiceHistoryPage({ params, record, scanId }: HistoryPageContext) {
  const { stripe } = record;
  let reviewReason: string | null = null;
  const page = await stripe.invoices.list(params);
  for (const invoice of page.data) {
    const recorded = await recordStripeInvoice({ ...record, invoice: await stripe.invoices.retrieve(invoice.id, { expand: ["discounts"] }),
      eventId: `history:${scanId}:${invoice.id}` });
    if (!recorded && invoice.status === "paid") {
      reviewReason = "historical_invoice_ownership_unknown";
    }
  }
  return { hasMore: page.has_more, cursor: page.data.at(-1)?.id ?? null, reviewReason };
}

async function recordCheckoutHistoryPage({ params, record, scanId }: HistoryPageContext) {
  const { stripe } = record;
  let reviewReason: string | null = null;
  const page = await stripe.checkout.sessions.list(params);
  for (const session of page.data) {
    if (session.mode === "payment" && !session.invoice) {
      const recorded = await recordStripeCheckout({ ...record, session, eventId: `history:${scanId}:${session.id}` });
      if (!recorded && session.payment_status !== "unpaid") {
        reviewReason = "historical_checkout_ownership_unknown";
      }
    }
  }
  return { hasMore: page.has_more, cursor: page.data.at(-1)?.id ?? null, reviewReason };
}

function historyContinuationStage({ history, hasMore, reviewReason, nextCustomer }: {
  history: PaymentHistoryState; hasMore: boolean; reviewReason: string | null; nextCustomer: number;
}): PaymentHistoryState["stage"] {
  if (reviewReason) {
    return "review";
  }
  if (hasMore) {
    return history.stage;
  }
  if (history.stage === "invoices") {
    return "sessions";
  }
  return nextCustomer < history.customerIds.length ? "invoices" : "complete";
}

interface HistoryPageContext {
  params: { customer: string; created: { lte: number }; limit: number; starting_after?: string };
  record: { stripe: Stripe; scope: ProviderScope; runtime: CommerceRuntime; eventCreatedAt: number };
  scanId: string;
}
