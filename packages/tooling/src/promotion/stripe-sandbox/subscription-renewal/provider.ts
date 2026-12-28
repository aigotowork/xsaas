/** @aiPurpose Attach and advance only a proved original native subscription's test clock. */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type Stripe from "stripe";
import { providerId } from "@xsaas/saas-server/modules/billing/commerce/facts/normalize.ts";
import { PROVIDER_PAGE_SIZE, readInvoiceCash, readProviderPages } from "@xsaas/saas-server/modules/billing/commerce/facts/provider/reads.ts";
import { CHECKOUT_PROVIDER_RETRY_HORIZON_MS } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { assertSandboxSubscriptionOrigin, assertSandboxRenewalProvider, assertSandboxInvoiceOwnership, selectSandboxClockAttachment, type SandboxSubscriptionScope,
  type SandboxSubscriptionOrigin, type SandboxRenewalProviderEvidence } from "./evidence";

const API_VERSION = "2026-08-26.dahlia";

export async function prepareSandboxSubscriptionClock({ stripe, scope, commandPath, frozenTimeSeconds }: {
  stripe: Stripe; scope: SandboxSubscriptionScope; commandPath: string; frozenTimeSeconds: number;
}): Promise<SandboxClockCommand> {
  const saved = await optionalCommand(commandPath);
  if (saved) {
    validateCommand(saved);
    check(saved.phase === "attach" && canonical(saved.scope) === canonical(scope) && saved.frozenTimeSeconds === frozenTimeSeconds, "command_changed");
    return saved;
  }
  const origin = await readSandboxSubscriptionOrigin({ stripe, scope });
  check(providerId(origin.customer.test_clock) === null && providerId(origin.subscription.test_clock) === null, "already_clock_bound");
  const end = origin.lines[0].period.end;
  check(Number.isSafeInteger(frozenTimeSeconds) && frozenTimeSeconds > Math.floor(Date.now() / 1000)
    && frozenTimeSeconds < end, "initial_clock_time");
  const command: SandboxClockCommand = { schemaVersion: 1, scope: structuredClone(scope), phase: "attach", preparedAt: Date.now(),
    clockId: null, frozenTimeSeconds, baselineTimeSeconds: null, idempotencyKey: key({ scope, phase: "attach" }), name: "promotion:" + scope.runId + ":" + scope.purchaseId };
  await saveCommand({ commandPath, command });
  return command;
}

/** @aiBehavior An accepted original clock is recovered through the unchanged Customer mapping, even after key expiry. */
export async function attachSandboxSubscriptionClock({ stripe, commandPath }: { stripe: Stripe; commandPath: string }): Promise<SandboxClockAttachment> {
  const command = await requiredCommand(commandPath);
  check(command.phase === "attach", "wrong_phase");
  const origin = await readSandboxSubscriptionOrigin({ stripe, scope: command.scope });
  const linked = providerId(origin.customer.test_clock);
  if (linked) {
    const clock = await stripe.testHelpers.testClocks.retrieve(linked);
    const state = selectSandboxClockAttachment({ command, origin, clock });
    return { command, clock, state, recovered: true };
  }
  check(providerId(origin.subscription.test_clock) === null, "subscription_clock_drift");
  assertRetryWindow(command);
  check(command.frozenTimeSeconds > Math.floor(Date.now() / 1000), "initial_clock_time_elapsed");
  const clock = await stripe.testHelpers.testClocks.create({ customer: command.scope.customerId,
    frozen_time: command.frozenTimeSeconds, name: command.name }, { idempotencyKey: command.idempotencyKey });
  const updated = await readSandboxSubscriptionOrigin({ stripe, scope: command.scope });
  const state = selectSandboxClockAttachment({ command, origin: updated, clock });
  return { command, clock, state, recovered: false };
}

/** Read only the accepted original clock; missing or changed membership never authorizes another create. */
export async function observeSandboxClockAttachment({ stripe, commandPath, clockId }: {
  stripe: Stripe; commandPath: string; clockId: string;
}): Promise<SandboxClockAttachment> {
  const command = await requiredCommand(commandPath);
  check(command.phase === "attach" && clockId.startsWith("clock_"), "wrong_phase");
  const origin = await readSandboxSubscriptionOrigin({ stripe, scope: command.scope });
  const clock = await stripe.testHelpers.testClocks.retrieve(clockId);
  check(clock.id === clockId, "attachment_clock_changed");
  const state = selectSandboxClockAttachment({ command, origin, clock });
  return { command, clock, state, recovered: true };
}

export async function prepareSandboxRenewalAdvance({ stripe, attachment, commandPath }: {
  stripe: Stripe; attachment: SandboxClockAttachment; commandPath: string;
}): Promise<SandboxClockCommand> {
  check(attachment.state === "ready", "attachment_pending");
  const saved = await optionalCommand(commandPath);
  if (saved) {
    validateCommand(saved);
    check(saved.phase === "advance" && canonical(saved.scope) === canonical(attachment.command.scope)
      && saved.clockId === attachment.clock.id, "command_changed");
    return saved;
  }
  const origin = await readSandboxSubscriptionOrigin({ stripe, scope: attachment.command.scope });
  const clock = await stripe.testHelpers.testClocks.retrieve(attachment.clock.id);
  check(clock.id === attachment.clock.id
    && selectSandboxClockAttachment({ command: attachment.command, origin, clock }) === "ready", "attachment_unconfirmed");
  const item = origin.subscription.items.data[0];
  check(item.current_period_start === origin.lines[0].period.start && item.current_period_end === origin.lines[0].period.end, "unseen_renewal");
  const command: SandboxClockCommand = { ...attachment.command, phase: "advance", preparedAt: Date.now(), clockId: clock.id,
    baselineTimeSeconds: clock.frozen_time, frozenTimeSeconds: item.current_period_end,
    idempotencyKey: key({ scope: attachment.command.scope, phase: "advance" }) };
  validateCommand(command);
  await saveCommand({ commandPath, command });
  return command;
}

/** @aiUsage Only an observed original invoice deadline or paidAt+frozen wait can authorize another same-cycle advance. */
export async function prepareSandboxRenewalSettlement({ stripe, boundary, commandPath, purpose }: {
  stripe: Stripe; boundary: SandboxClockCommand; commandPath: string; purpose: "finalization" | "maturity";
}): Promise<SandboxClockCommand> {
  validateCommand(boundary);
  check(boundary.phase === "advance" && !boundary.purpose && boundary.clockId, "boundary_command");
  const saved = await optionalCommand(commandPath);
  if (saved) {
    validateCommand(saved);
    check(saved.purpose === purpose && saved.clockId === boundary.clockId && canonical(saved.scope) === canonical(boundary.scope)
      && saved.boundaryTimeSeconds === boundary.frozenTimeSeconds, "command_changed");
    return saved;
  }
  const origin = await readSandboxSubscriptionOrigin({ stripe, scope: boundary.scope });
  const clock = await stripe.testHelpers.testClocks.retrieve(boundary.clockId);
  assertClockOwnership({ command: boundary, origin, clock });
  check(clock.status === "ready" && clock.frozen_time >= boundary.frozenTimeSeconds, "clock_not_ready");
  const invoices = await completePages((cursor) => stripe.invoices.list({ subscription: boundary.scope.subscriptionId,
    customer: boundary.scope.customerId, ...page(cursor) }));
  check(invoices.length === 2 && invoices.some((invoice) => invoice.id === boundary.scope.firstInvoiceId), "renewal_population");
  const invoice = invoices.find((item) => item.id !== boundary.scope.firstInvoiceId)!;
  const lines = await completePages((cursor) => stripe.invoices.listLineItems(invoice.id, { ...page(cursor),
    expand: ["data.discounts", "data.discount_amounts.discount"] }));
  assertSandboxInvoiceOwnership({ scope: boundary.scope, invoice, lines });
  check(invoice.billing_reason === "subscription_cycle" && lines[0].period.start === boundary.frozenTimeSeconds, "renewal_boundary");
  const target = purpose === "finalization" ? invoice.automatically_finalizes_at : (invoice.status_transitions.paid_at ?? 0) + 120;
  check(purpose === "finalization" ? invoice.status === "draft" : invoice.status === "paid" && invoice.status_transitions.paid_at,
    "settlement_invoice_state");
  check(Number.isSafeInteger(target) && target! > clock.frozen_time && target! < lines[0].period.end, "settlement_deadline");
  const command: SandboxClockCommand = { ...boundary, purpose, preparedAt: Date.now(), baselineTimeSeconds: clock.frozen_time,
    frozenTimeSeconds: target!, renewalInvoiceId: invoice.id, boundaryTimeSeconds: boundary.frozenTimeSeconds,
    idempotencyKey: key({ scope: boundary.scope, phase: purpose }) };
  await saveCommand({ commandPath, command });
  return command;
}

/** @aiUsage Poll the same command until ready; ready alone never proves an invoice was paid or delivered. */
export async function advanceSandboxRenewalClock({ stripe, commandPath }: { stripe: Stripe; commandPath: string }) {
  const command = await requiredCommand(commandPath);
  check(command.phase === "advance" && command.clockId, "wrong_phase");
  const origin = await readSandboxSubscriptionOrigin({ stripe, scope: command.scope });
  const clock = await stripe.testHelpers.testClocks.retrieve(command.clockId);
  assertClockOwnership({ command, origin, clock });
  if (clock.status === "ready" && clock.frozen_time === command.frozenTimeSeconds
    || clock.status === "advancing" && clock.status_details.advancing?.target_frozen_time === command.frozenTimeSeconds) {
    return { command, clock, recovered: true };
  }
  check(clock.status === "ready" && clock.frozen_time === command.baselineTimeSeconds, "clock_target_drift");
  assertRetryWindow(command);
  const advanced = await stripe.testHelpers.testClocks.advance(clock.id, { frozen_time: command.frozenTimeSeconds }, { idempotencyKey: command.idempotencyKey });
  check(advanced.id === clock.id && !advanced.livemode && (advanced.status === "advancing"
    ? advanced.status_details.advancing?.target_frozen_time === command.frozenTimeSeconds
    : advanced.status === "ready" && advanced.frozen_time === command.frozenTimeSeconds), "advance_unconfirmed");
  return { command, clock: advanced, recovered: false };
}

async function readSandboxSubscriptionOrigin({ stripe, scope }: { stripe: Stripe; scope: SandboxSubscriptionScope }): Promise<SandboxSubscriptionOrigin> {
  check(stripe.getApiField("version") === API_VERSION && scope.apiVersion === API_VERSION && scope.mode === "test", "api_or_mode");
  const [account, balance] = await Promise.all([stripe.accounts.retrieve(null), stripe.balance.retrieve()]);
  check(account.id === scope.accountId && !balance.livemode, "account_or_mode");
  const [session, customer, subscription, invoice, lines, subscriptions, schedules, quotes] = await Promise.all([
    stripe.checkout.sessions.retrieve(scope.checkoutSessionId), stripe.customers.retrieve(scope.customerId),
    stripe.subscriptions.retrieve(scope.subscriptionId), stripe.invoices.retrieve(scope.firstInvoiceId, { expand: ["discounts"] }),
    completePages((cursor) => stripe.invoices.listLineItems(scope.firstInvoiceId, { ...page(cursor),
      expand: ["data.discounts", "data.discount_amounts.discount"] })),
    completePages((cursor) => stripe.subscriptions.list({ customer: scope.customerId, status: "all", ...page(cursor) })),
    completePages((cursor) => stripe.subscriptionSchedules.list({ customer: scope.customerId, ...page(cursor) })),
    completePages((cursor) => stripe.quotes.list({ customer: scope.customerId, ...page(cursor) })),
  ]);
  check(!customer.deleted, "customer_deleted");
  const origin = { session, customer, subscription, invoice, lines, subscriptions, schedules, quotes };
  assertSandboxSubscriptionOrigin({ scope, origin });
  return origin;
}

export async function readSandboxSubscriptionRenewal({ stripe, scope, advance }: {
  stripe: Stripe; scope: SandboxSubscriptionScope; advance: SandboxClockCommand;
}): Promise<SandboxRenewalProviderEvidence> {
  validateCommand(advance);
  check(advance.phase === "advance" && advance.clockId && canonical(advance.scope) === canonical(scope), "advance_scope");
  const origin = await readSandboxSubscriptionOrigin({ stripe, scope });
  const clock = await stripe.testHelpers.testClocks.retrieve(advance.clockId);
  const invoices = await completePages((cursor) => stripe.invoices.list({ subscription: scope.subscriptionId, customer: scope.customerId, ...page(cursor) }));
  check(invoices.length === 2 && invoices.some((invoice) => invoice.id === scope.firstInvoiceId), "renewal_population");
  const selected = invoices.find((invoice) => invoice.id !== scope.firstInvoiceId)!;
  const invoice = await stripe.invoices.retrieve(selected.id, { expand: ["discounts"] });
  check(invoice.id === selected.id, "renewal_invoice_changed");
  const [lines, payments, events, firstCash, renewalCash] = await Promise.all([
    completePages((cursor) => stripe.invoices.listLineItems(invoice.id, { ...page(cursor),
      expand: ["data.discounts", "data.discount_amounts.discount"] })),
    completePages((cursor) => stripe.invoicePayments.list({ invoice: invoice.id, status: "paid", ...page(cursor) })),
    completePages((cursor) => stripe.events.list({ type: "invoice.paid", created: { gte: scope.runStartedAtSeconds }, ...page(cursor) })),
    readInvoiceCash({ stripe, invoice: origin.invoice }), readInvoiceCash({ stripe, invoice }),
  ]);
  const originalEvents = events.filter((event) => event.data.object.object === "invoice" && event.data.object.id === invoice.id);
  const firstEvents = events.filter((event) => event.data.object.object === "invoice" && event.data.object.id === scope.firstInvoiceId);
  const evidence = { origin, clock, advance, invoice, lines, payments, events: originalEvents, firstEvents,
    wallObservedAtSeconds: Math.floor(Date.now() / 1000), firstCash, renewalCash };
  assertSandboxRenewalProvider({ scope, evidence });
  return evidence;
}

function assertClockOwnership({ command, origin, clock }: {
  command: SandboxClockCommand; origin: SandboxSubscriptionOrigin; clock: Stripe.TestHelpers.TestClock;
}) {
  check(!clock.livemode && clock.id === command.clockId && clock.name === command.name
    && providerId(origin.customer.test_clock) === clock.id && providerId(origin.subscription.test_clock) === clock.id, "clock_ownership");
}

async function completePages<T extends { id: string }>(fetchPage: (cursor?: string) => Promise<{ data: T[]; has_more: boolean }>): Promise<T[]> {
  const result = await readProviderPages({ fetchPage });
  check(result.complete && new Set(result.data.map((row) => row.id)).size === result.data.length, "provider_population_incomplete");
  return result.data;
}

function page(cursor?: string) {
  return { limit: PROVIDER_PAGE_SIZE, ...(cursor ? { starting_after: cursor } : {}) };
}

function assertRetryWindow(command: SandboxClockCommand) {
  const elapsed = Date.now() - command.preparedAt;
  check(elapsed >= 0 && elapsed < CHECKOUT_PROVIDER_RETRY_HORIZON_MS, "original_key_window_elapsed");
}

function validateCommand(command: SandboxClockCommand) {
  const { scope } = command;
  check(command.schemaVersion === 1 && ["attach", "advance"].includes(command.phase) && scope?.mode === "test"
    && scope.apiVersion === API_VERSION && Number.isSafeInteger(command.preparedAt) && Number.isSafeInteger(command.frozenTimeSeconds)
    && command.idempotencyKey === key({ scope, phase: command.purpose ?? command.phase }) && command.name === "promotion:" + scope.runId + ":" + scope.purchaseId, "command_invalid");
  check(command.phase === "attach" ? command.clockId === null && command.baselineTimeSeconds === null
    : Boolean(command.clockId?.startsWith("clock_")) && Number.isSafeInteger(command.baselineTimeSeconds)
      && command.frozenTimeSeconds > command.baselineTimeSeconds!, "command_invalid");
  check(command.purpose === undefined || command.phase === "advance" && ["finalization", "maturity"].includes(command.purpose)
    && command.renewalInvoiceId?.startsWith("in_") && Number.isSafeInteger(command.boundaryTimeSeconds)
    && command.boundaryTimeSeconds! <= command.baselineTimeSeconds!, "command_invalid");
}

async function saveCommand({ commandPath, command }: { commandPath: string; command: SandboxClockCommand }) {
  await mkdir(dirname(commandPath), { recursive: true, mode: 0o700 });
  await writeFile(commandPath, JSON.stringify(command) + "\n", { flag: "wx", mode: 0o600 });
}

async function optionalCommand(commandPath: string): Promise<SandboxClockCommand | null> {
  try {
    return JSON.parse(await readFile(commandPath, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

async function requiredCommand(commandPath: string) {
  const command = await optionalCommand(commandPath);
  check(command, "command_missing");
  validateCommand(command);
  return command;
}

/** Read and validate persisted commands before any provider call or new target selection. */
export async function readSandboxClockCommand(commandPath: string): Promise<SandboxClockCommand | null> {
  const command = await optionalCommand(commandPath);
  if (command) {
    validateCommand(command);
  }
  return command;
}

function key({ scope, phase }: { scope: SandboxSubscriptionScope; phase: SandboxClockCommand["phase"] | "finalization" | "maturity" }) {
  return "promotion-sandbox:" + scope.runId + ":" + scope.purchaseId + ":clock:" + phase;
}

function check(condition: unknown, code: string): asserts condition {
  if (!condition) {
    throw new Error("sandbox_subscription:" + code);
  }
}

export interface SandboxClockCommand {
  schemaVersion: 1; scope: SandboxSubscriptionScope; phase: "attach" | "advance"; preparedAt: number;
  clockId: string | null; frozenTimeSeconds: number; baselineTimeSeconds: number | null; idempotencyKey: string; name: string;
  purpose?: "finalization" | "maturity"; renewalInvoiceId?: string; boundaryTimeSeconds?: number;
}
export interface SandboxClockAttachment { command: SandboxClockCommand; clock: Stripe.TestHelpers.TestClock; state: "pending" | "ready"; recovered: boolean }
