/** @aiPurpose Apply persisted bounded test-only commands to the original P2 clock, subscription and third invoice. */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type Stripe from "stripe";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { providerId } from "@xsaas/saas-server/modules/billing/commerce/facts/normalize.ts";
import { PROVIDER_PAGE_SIZE, readInvoiceCash, readProviderPages } from "@xsaas/saas-server/modules/billing/commerce/facts/provider/reads.ts";
import { assertSandboxRecoveryPlan, assertSandboxRecoveryRetry, type SandboxRecoveryPlan } from "./plan";
import { assertSandboxThirdInvoice, assertSandboxRecoveryOrigin, type SandboxThirdInvoiceEvidence } from "./evidence";
import { assertSandboxRenewalProvider, type SandboxRenewalProviderEvidence } from "../subscription-renewal/evidence";

const JOURNAL = "p3-commands.private.json";
const OWNER_KEY = "promotionRunId";

/** @aiUsage Persist before creation; a lost method reply reuses the same original key and stops after 23h. */
export async function prepareSandboxThirdInvoice(input: SandboxRecoveryProviderInput): Promise<SandboxRecoveryJournal> {
  const { stripe, plan, accepted, directory } = input;
  assertSandboxRecoveryPlan({ plan, scope: plan.scope, accepted });
  const saved = await loadJournal(input);
  const current = await readCurrent(input);
  const third = current.invoices.filter((invoice) => ![plan.scope.firstInvoiceId, plan.secondInvoiceId].includes(invoice.id));
  if (third.length > 0) {
    check(saved && third.length === 1 && (!saved.thirdInvoiceId || saved.thirdInvoiceId === third[0].id)
      && saved.clocks.boundary === plan.boundary && saved.failureMethodId, "unprepared_third_invoice");
    return saved;
  }
  check(current.invoices.length === 2 && current.invoices.every((invoice) => invoice.status === "paid")
    && current.invoices.some((invoice) => invoice.id === plan.scope.firstInvoiceId)
    && current.invoices.some((invoice) => invoice.id === plan.secondInvoiceId), "p2_population");
  assertSandboxRenewalProvider({ scope: plan.scope, evidence: { ...accepted,
    origin: { ...accepted.origin, customer: current.customer, subscription: current.subscription }, clock: current.clock } });
  const journal = saved ?? { schemaVersion: 1, plan: structuredClone(plan), failureMethodId: null, recoveryMethodId: null,
    thirdInvoiceId: null, originalDefaultMethodId: providerId(current.subscription.default_payment_method), clocks: {},
    failureCreationAttempted: false, recoveryCreationAttempted: false };
  await saveJournal({ directory, journal });
  journal.failureMethodId = await ensureMethod({ input, journal, kind: "failure" });
  const subscription = await stripe.subscriptions.retrieve(plan.scope.subscriptionId);
  if (providerId(subscription.default_payment_method) !== journal.failureMethodId) {
    retry(plan);
    const changed = await stripe.subscriptions.update(subscription.id, { default_payment_method: journal.failureMethodId },
      { idempotencyKey: plan.keyPrefix + ":arm" });
    check(providerId(changed.default_payment_method) === journal.failureMethodId, "method_not_armed");
  }
  return journal;
}

/** @aiUsage Only boundary, observed draft finalization, and paid_at+1 history fencing may advance the same clock. */
export async function advanceSandboxThirdClock({ input, purpose }: {
  input: SandboxRecoveryProviderInput; purpose: "boundary" | "finalization" | "history";
}): Promise<Stripe.TestHelpers.TestClock> {
  const journal = await requiredJournal(input);
  check(journal.failureMethodId, "method_not_prepared");
  const { plan, stripe, directory } = input;
  const current = await readCurrent(input);
  let target = journal.clocks[purpose];
  if (!target) {
    target = await prepareClockTarget({ input, purpose, journal, current });
    journal.clocks[purpose] = target;
    await saveJournal({ directory, journal });
  }
  const clock = current.clock;
  const later = purpose === "boundary" ? [journal.clocks.finalization, journal.clocks.history]
    : purpose === "finalization" ? [journal.clocks.history] : [];
  if (clock.status === "ready" && later.some((time) => time === clock.frozen_time)) {
    return clock;
  }
  if (clock.status === "ready" && clock.frozen_time === target
    || clock.status === "advancing" && clock.status_details.advancing?.target_frozen_time === target) {
    return clock;
  }
  check(clock.status === "ready" && clock.frozen_time < target, "clock_target_drift");
  retry(plan);
  return stripe.testHelpers.testClocks.advance(plan.clockId, { frozen_time: target }, { idempotencyKey: plan.keyPrefix + ":clock:" + purpose });
}

async function prepareClockTarget({ input, purpose, journal, current }: Parameters<typeof advanceSandboxThirdClock>[0] & {
  journal: SandboxRecoveryJournal; current: Awaited<ReturnType<typeof readCurrent>>;
}) {
  const { plan } = input;
  let target: number;
  if (purpose === "boundary") {
    check(current.invoices.length === 2 && providerId(current.subscription.default_payment_method) === journal.failureMethodId,
    "boundary_not_armed");
    target = plan.boundary;
  } else {
    const evidence = await readSandboxThirdInvoice(input);
    assertSandboxThirdInvoice({ plan, accepted: input.accepted, evidence, state: purpose === "finalization" ? "draft" : "paid" });
    target = purpose === "finalization" ? evidence.invoice.automatically_finalizes_at ?? 0
      : evidence.invoice.status_transitions.paid_at! + 1;
    check(Number.isSafeInteger(target) && target > current.clock.frozen_time && target < evidence.lines[0].period.end, "clock_deadline");
    journal.thirdInvoiceId = evidence.invoice.id;
  }
  return target;
}

/** @aiUsage All collections are bounded and complete; never interpret a truncated population as the third invoice. */
export async function readSandboxThirdInvoice(input: SandboxRecoveryProviderInput): Promise<SandboxThirdInvoiceEvidence> {
  const { plan, stripe, directory } = input;
  const current = await readCurrent(input);
  const third = current.invoices.filter((invoice) => ![plan.scope.firstInvoiceId, plan.secondInvoiceId].includes(invoice.id));
  check(current.invoices.length === 3 && third.length === 1, "exact_third_population");
  const invoice = await stripe.invoices.retrieve(third[0].id, { expand: ["discounts"] });
  check(invoice.id === third[0].id, "selected_invoice_changed");
  const journal = await requiredJournal(input);
  check(!journal.thirdInvoiceId || journal.thirdInvoiceId === invoice.id, "saved_invoice_changed");
  if (!journal.thirdInvoiceId) {
    journal.thirdInvoiceId = invoice.id;
    await saveJournal({ directory, journal });
  }
  const [lines, cash, failed, action, paid, allocations] = await Promise.all([
    completePages((cursor) => stripe.invoices.listLineItems(invoice.id, { ...page(cursor),
      expand: ["data.discounts", "data.discount_amounts.discount"] })), readInvoiceCash({ stripe, invoice }),
    events({ stripe, plan, type: "invoice.payment_failed" }), events({ stripe, plan, type: "invoice.payment_action_required" }),
    events({ stripe, plan, type: "invoice.paid" }),
    completePages((cursor) => stripe.invoicePayments.list({ invoice: invoice.id, ...page(cursor) })),
  ]);
  const attempts = allocations.filter((payment) => payment.payment.type === "payment_intent");
  check(invoice.status === "draft" || attempts.length === 1 && attempts[0].livemode === false
    && providerId(attempts[0].invoice) === invoice.id, "invoice_payment_attempt");
  const intent = attempts[0] ? await stripe.paymentIntents.retrieve(providerId(attempts[0].payment.payment_intent)!) : null;
  const attemptIntent = intent ? { id: intent.id, livemode: intent.livemode, customerId: providerId(intent.customer), currency: intent.currency,
    amount: intent.amount, amount_received: intent.amount_received, status: intent.status,
    errorCode: intent.last_payment_error?.code ?? null, requiresAction: intent.next_action !== null,
    latestChargeId: providerId(intent.latest_charge) } : null;
  return { ...current, invoice, lines, cash, attemptIntent, wallObservedAtSeconds: Math.floor(Date.now() / 1000),
    events: [...failed, ...action, ...paid].filter((event) => event.data.object.object === "invoice" && event.data.object.id === invoice.id) };
}

/** @aiUsage Refuse paid-out-of-band/forgiveness; observe the same invoice after unknown outcomes before retrying its fixed pay key. */
export async function recoverSandboxThirdInvoice(input: SandboxRecoveryProviderInput): Promise<SandboxThirdInvoiceEvidence> {
  const { plan, stripe, directory } = input;
  const journal = await requiredJournal(input);
  const before = await readSandboxThirdInvoice(input);
  check(before.invoice.id === journal.thirdInvoiceId, "pay_invoice_changed");
  if (before.invoice.status === "paid") {
    assertSandboxThirdInvoice({ plan, accepted: input.accepted, evidence: before, state: "paid" });
    check(journal.recoveryIntentId && journal.recoveryIntentId === before.attemptIntent?.id, "paid_intent_changed");
    return before;
  }
  check(!journal.recoveryIntentId || journal.recoveryIntentId === before.attemptIntent?.id, "pay_intent_changed");
  journal.recoveryIntentId = before.attemptIntent?.id;
  await saveJournal({ directory, journal });
  assertSandboxThirdInvoice({ plan, accepted: input.accepted, evidence: before, state: "unsettled" });
  journal.recoveryMethodId = await ensureMethod({ input, journal, kind: "recovery" });
  await saveJournal({ directory, journal });
  retry(plan);
  const result = await stripe.invoices.pay(journal.thirdInvoiceId, { payment_method: journal.recoveryMethodId, off_session: true },
    { idempotencyKey: plan.keyPrefix + ":pay" });
  check(result.id === journal.thirdInvoiceId, "pay_response_changed");
  return readSandboxThirdInvoice(input);
}

/** @aiUsage Cancel only the proved original subscription before detaching exact journal-owned methods; retain the original clock for automatic expiry. */
export async function cleanupSandboxThirdInvoice(input: SandboxRecoveryProviderInput) {
  const journal = await loadJournal(input);
  if (!journal) {
    return { completed: true, action: "no_p3_commands", clockCleanup: "retained_until_automatic_expiry" };
  }
  const { stripe, plan } = input;
  const current = await readCurrent({ ...input, cleanup: true });
  if (current.subscription.status !== "canceled") {
    retry(plan);
    const canceled = await stripe.subscriptions.cancel(plan.scope.subscriptionId, {}, { idempotencyKey: plan.keyPrefix + ":cancel" });
    check(canceled.id === plan.scope.subscriptionId && canceled.status === "canceled", "cancel_unconfirmed");
  }
  await recoverCleanupMethods({ input, journal });
  const detached = [];
  for (const id of [journal.failureMethodId, journal.recoveryMethodId]) {
    if (!id) {
      continue;
    }
    const method = await stripe.paymentMethods.retrieve(id);
    check(!method.livemode && method.id === id && method.metadata?.[OWNER_KEY] === plan.scope.runId
      && method.metadata?.purchaseId === plan.scope.purchaseId && method.id !== journal.originalDefaultMethodId
      && (!method.customer || providerId(method.customer) === plan.scope.customerId), "cleanup_method_scope");
    if (method.customer) {
      retry(plan);
      const result = await stripe.paymentMethods.detach(id, {}, { idempotencyKey: plan.keyPrefix + ":detach:" + id });
      check(result.id === id && result.customer === null, "detach_unconfirmed");
    }
    detached.push(id);
  }
  return { completed: true, action: "original_subscription_canceled_owned_methods_detached", detached,
    clockId: plan.clockId, clockCleanup: "retained_until_automatic_expiry", deletesAfter: current.clock.deletes_after };
}

async function recoverCleanupMethods({ input, journal }: { input: SandboxRecoveryProviderInput; journal: SandboxRecoveryJournal }) {
  const { plan, stripe } = input;
  for (const kind of ["failure", "recovery"] as const) {
    const field = kind === "failure" ? "failureMethodId" : "recoveryMethodId";
    if (!journal[field] && journal[kind === "failure" ? "failureCreationAttempted" : "recoveryCreationAttempted"]) {
      retry(plan);
      const recovered = await stripe.paymentMethods.create({ type: "card", card: { token: kind === "failure" ? plan.failureToken : plan.recoveryToken },
        metadata: { [OWNER_KEY]: plan.scope.runId, purchaseId: plan.scope.purchaseId, recoveryKind: kind } },
      { idempotencyKey: plan.keyPrefix + ":method:" + kind });
      check(!recovered.livemode && recovered.id.startsWith("pm_") && !recovered.id.startsWith("pm_card_"), "cleanup_creation_unconfirmed");
      journal[field] = recovered.id;
      await saveJournal({ directory: input.directory, journal });
    }
  }
}

async function ensureMethod({ input, journal, kind }: {
  input: SandboxRecoveryProviderInput; journal: SandboxRecoveryJournal; kind: "failure" | "recovery";
}) {
  const { plan, stripe, directory } = input;
  const field = kind === "failure" ? "failureMethodId" : "recoveryMethodId";
  let id = journal[field];
  if (!id) {
    retry(plan);
    journal[kind === "failure" ? "failureCreationAttempted" : "recoveryCreationAttempted"] = true;
    await saveJournal({ directory, journal });
    const created = await stripe.paymentMethods.create({ type: "card", card: { token: kind === "failure" ? plan.failureToken : plan.recoveryToken },
      metadata: { [OWNER_KEY]: plan.scope.runId, purchaseId: plan.scope.purchaseId, recoveryKind: kind } },
    { idempotencyKey: plan.keyPrefix + ":method:" + kind });
    check(!created.livemode && created.type === "card" && created.id.startsWith("pm_") && !created.id.startsWith("pm_card_"), "method_create");
    id = created.id;
    journal[field] = id;
    await saveJournal({ directory, journal });
  }
  let method = await stripe.paymentMethods.retrieve(id);
  check(!method.livemode && method.metadata?.[OWNER_KEY] === plan.scope.runId && method.metadata?.purchaseId === plan.scope.purchaseId
    && method.metadata?.recoveryKind === kind && (!method.customer || providerId(method.customer) === plan.scope.customerId), "method_scope");
  if (!method.customer) {
    retry(plan);
    method = await stripe.paymentMethods.attach(id, { customer: plan.scope.customerId }, { idempotencyKey: plan.keyPrefix + ":attach:" + kind });
  }
  check(providerId(method.customer) === plan.scope.customerId, "method_attachment");
  return id;
}

async function readCurrent({ stripe, plan, accepted, cleanup }: SandboxRecoveryProviderInput & { cleanup?: boolean }) {
  assertSandboxRecoveryPlan({ plan, scope: plan.scope, accepted });
  check(stripe.getApiField("version") === plan.scope.apiVersion, "api_version");
  const [account, balance] = await Promise.all([stripe.accounts.retrieve(null), stripe.balance.retrieve()]);
  check(account.id === plan.scope.accountId && !balance.livemode, "account_or_mode");
  const [customer, subscription, clock, invoices, subscriptions, schedules, quotes] = await Promise.all([
    stripe.customers.retrieve(plan.scope.customerId), stripe.subscriptions.retrieve(plan.scope.subscriptionId),
    stripe.testHelpers.testClocks.retrieve(plan.clockId),
    completePages((cursor) => stripe.invoices.list({ subscription: plan.scope.subscriptionId, customer: plan.scope.customerId, ...page(cursor) })),
    completePages((cursor) => stripe.subscriptions.list({ customer: plan.scope.customerId, status: "all", ...page(cursor) })),
    completePages((cursor) => stripe.subscriptionSchedules.list({ customer: plan.scope.customerId, ...page(cursor) })),
    completePages((cursor) => stripe.quotes.list({ customer: plan.scope.customerId, ...page(cursor) })),
  ]);
  check(!customer.deleted, "customer_deleted");
  assertSandboxRecoveryOrigin({ plan, customer, subscription, cleanup });
  check(subscriptions.length === 1 && subscriptions[0].id === subscription.id && schedules.length === 0 && quotes.length === 0
    && clock.id === plan.clockId && !clock.livemode && clock.name === accepted.clock.name, "current_scope");
  return { customer, subscription, clock, invoices };
}

async function events({ stripe, plan, type }: { stripe: Stripe; plan: SandboxRecoveryPlan; type: string }) {
  return completePages((cursor) => stripe.events.list({ type, created: { gte: plan.scope.runStartedAtSeconds }, ...page(cursor) }));
}

async function completePages<T extends { id: string }>(fetchPage: (cursor?: string) => Promise<{ data: T[]; has_more: boolean }>) {
  const result = await readProviderPages({ fetchPage });
  check(result.complete && new Set(result.data.map((row) => row.id)).size === result.data.length, "provider_population_incomplete");
  return result.data;
}

function page(cursor?: string) {
  return { limit: PROVIDER_PAGE_SIZE, ...(cursor ? { starting_after: cursor } : {}) };
}

function retry(plan: SandboxRecoveryPlan) {
  assertSandboxRecoveryRetry({ preparedAt: plan.preparedAt, now: Date.now() });
}

async function loadJournal({ directory, plan, accepted }: SandboxRecoveryProviderInput): Promise<SandboxRecoveryJournal | null> {
  let journal: SandboxRecoveryJournal;
  try {
    journal = JSON.parse(await readFile(join(directory, JOURNAL), "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw error;
  }
  assertSandboxRecoveryPlan({ plan: journal.plan, scope: plan.scope, accepted });
  check(journal.schemaVersion === 1 && canonical(journal.plan) === canonical(plan)
    && Object.keys(journal.clocks).every((key) => ["boundary", "finalization", "history"].includes(key))
    && Object.values(journal.clocks).every((time) => Number.isSafeInteger(time) && time >= plan.boundary), "journal_changed");
  return journal;
}

async function requiredJournal(input: SandboxRecoveryProviderInput) {
  const journal = await loadJournal(input);
  check(journal, "journal_missing");
  return journal;
}

async function saveJournal({ directory, journal }: { directory: string; journal: SandboxRecoveryJournal }) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const path = join(directory, JOURNAL);
  await writeFile(path + ".tmp", JSON.stringify(journal) + "\n", { mode: 0o600 });
  await rename(path + ".tmp", path);
}

function check(condition: unknown, code: string): asserts condition {
  if (!condition) {
    throw new Error("sandbox_invoice_recovery_provider:" + code);
  }
}

interface SandboxRecoveryProviderInput { stripe: Stripe; plan: SandboxRecoveryPlan; accepted: SandboxRenewalProviderEvidence; directory: string }
interface SandboxRecoveryJournal {
  schemaVersion: number; plan: SandboxRecoveryPlan; failureMethodId: string | null; recoveryMethodId: string | null;
  thirdInvoiceId: string | null; originalDefaultMethodId: string | null; clocks: Partial<Record<"boundary" | "finalization" | "history", number>>;
  failureCreationAttempted: boolean; recoveryCreationAttempted: boolean;
  recoveryIntentId?: string;
}
