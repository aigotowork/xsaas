import type Stripe from "stripe";
import { expect, test } from "vitest";
import { assertSandboxRenewalProvider, assertSandboxSubscriptionOrigin, assertSandboxInvoiceEvent, selectSandboxClockAttachment } from "./evidence";
import { renewalFixture } from "./fixtures";

test("proves distinct original and renewal invoice cash without copying Session identity", () => {
  const fixture = renewalFixture();
  expect(() => assertSandboxSubscriptionOrigin(fixture)).not.toThrow();
  expect(() => assertSandboxRenewalProvider({ scope: fixture.scope, evidence: fixture.evidence })).not.toThrow();
});

test.each(["foreign_customer", "foreign_subscription", "reused_cash", "wrong_event", "wrong_api", "not_ready", "proration", "extra_line", "discount", "coverage", "foreign_clock"])("refuses %s lineage", (kind) => {
  const { scope, evidence } = renewalFixture();
  if (kind === "foreign_customer") {
    evidence.invoice.customer = "cus_foreign";
  }
  if (kind === "foreign_subscription") {
    evidence.origin.subscriptions.push({ ...evidence.origin.subscription, id: "sub_foreign" });
  }
  if (kind === "reused_cash") {
    evidence.firstCash.chargeIds = [...evidence.renewalCash.chargeIds];
  }
  if (kind === "wrong_event") {
    const event = evidence.events[0];
    if (event.type !== "invoice.paid") {
      throw new Error("invoice_paid_fixture_required");
    }
    event.data.object.id = scope.firstInvoiceId;
  }
  if (kind === "wrong_api") {
    scope.apiVersion = "wrong";
  }
  if (kind === "not_ready") {
    evidence.clock.status = "advancing";
  }
  if (kind === "proration") {
    evidence.lines[0].parent!.subscription_item_details!.proration = true;
  }
  if (kind === "extra_line") {
    evidence.lines.push({ ...evidence.lines[0], id: "extra" });
  }
  if (kind === "discount") {
    evidence.invoice.total_discount_amounts = [{ amount: 100, discount: "di_foreign" }];
  }
  if (kind === "coverage") {
    evidence.lines[0].period.start += 1;
  }
  if (kind === "foreign_clock") {
    evidence.origin.customer.test_clock = "clock_foreign";
  }
  expect(() => assertSandboxRenewalProvider({ scope, evidence })).toThrow("sandbox_subscription_evidence:");
});

test.each(["ready", "pending", "at_target_pending"])("selects %s attachment without treating advancing as ready", (kind) => {
  const fixture = attachmentFixture();
  if (kind !== "ready") {
    fixture.clock.status = "advancing";
    fixture.clock.status_details = { advancing: { target_frozen_time: fixture.command.frozenTimeSeconds } };
    fixture.clock.frozen_time -= kind === "pending" ? 1 : 0;
  }
  expect(selectSandboxClockAttachment(fixture)).toBe(kind === "ready" ? "ready" : "pending");
});

test.each(["ready_target", "pending_target", "missing_target", "overshot_time", "fractional_time", "name", "customer", "subscription", "live", "status"])("refuses %s attachment observation", (kind) => {
  const fixture = attachmentFixture();
  fixture.clock.status = "advancing";
  fixture.clock.status_details = { advancing: { target_frozen_time: fixture.command.frozenTimeSeconds } };
  if (kind === "ready_target") {
    fixture.clock.status = "ready";
    fixture.clock.frozen_time -= 1;
  }
  if (kind === "pending_target") {
    fixture.clock.status_details.advancing!.target_frozen_time += 1;
  }
  if (kind === "missing_target") {
    fixture.clock.status_details = {};
  }
  if (kind === "overshot_time" || kind === "fractional_time") {
    fixture.clock.frozen_time += kind === "overshot_time" ? 1 : -0.5;
  }
  if (kind === "name") {
    fixture.clock.name = "foreign";
  }
  if (kind === "customer") {
    fixture.origin.customer.test_clock = "clock_foreign";
  }
  if (kind === "subscription") {
    fixture.origin.subscription.test_clock = "clock_foreign";
  }
  if (kind === "live") {
    fixture.clock.livemode = true;
  }
  if (kind === "status") {
    fixture.clock.status = "internal_failure";
  }
  expect(() => selectSandboxClockAttachment(fixture)).toThrow("sandbox_subscription_evidence:attachment_");
});

function attachmentFixture() {
  const { evidence } = renewalFixture();
  return { origin: evidence.origin, clock: evidence.clock,
    command: { ...evidence.advance, phase: "attach" as const, clockId: null, baselineTimeSeconds: null,
      idempotencyKey: evidence.advance.idempotencyKey.replace(/advance$/, "attach") } };
}

test.each(["current", "legacy", "hybrid", "expanded_legacy", "null_version"])("%s raw event retains original version/body across wall/provider times", (shape) => {
  const { scope, evidence } = renewalFixture();
  const invoice = evidence.invoice;
  invoice.created = 1796241642;
  invoice.status_transitions.paid_at = 1796245242;
  const event = structuredClone(evidence.events[0]);
  event.created = 1793649788;
  event.api_version = shape === "current" ? scope.apiVersion : shape === "null_version" ? null : "2024-11-20.acacia";
  const signed = structuredClone(invoice);
  if (shape !== "current") {
    Object.assign(signed, { subscription: shape === "expanded_legacy" ? { id: scope.subscriptionId } : scope.subscriptionId });
    if (shape !== "hybrid") {
      signed.parent = null;
    }
  }
  event.data.object = signed;
  scope.runStartedAtSeconds = event.created - 1;
  const raw = JSON.stringify(event);
  assertSandboxInvoiceEvent({ scope, event, invoice, expectedType: "invoice.paid", wallObservedAtSeconds: event.created + 1 });
  expect(event.created).toBeLessThan(invoice.created);
  expect(JSON.stringify(event)).toBe(raw);
});

test.each(["account", "event_live", "invoice_live", "customer", "subscription", "missing_subscription", "conflicting_subscription", "invoice_id", "currency", "status", "amount", "paid_at", "created", "before_run", "after_observed", "fractional_wall"])("refuses %s event origin or same-domain time despite a valid legacy version", (kind) => {
  const { scope, evidence } = renewalFixture();
  const event = evidence.events[0];
  event.api_version = "2024-11-20.acacia";
  const invoice = evidence.invoice;
  const signed = eventInvoice(event);
  if (kind === "account") {
    event.account = "acct_foreign";
  }
  if (kind === "event_live") {
    event.livemode = true;
  }
  if (kind === "invoice_live") {
    signed.livemode = true;
  }
  if (kind === "customer") {
    signed.customer = "cus_foreign";
  }
  if (kind === "subscription") {
    signed.parent!.subscription_details!.subscription = "sub_foreign";
  }
  if (kind === "missing_subscription") {
    signed.parent = null;
  }
  if (kind === "conflicting_subscription") {
    Object.assign(signed, { subscription: "sub_foreign" });
  }
  if (kind === "invoice_id") {
    signed.id = scope.firstInvoiceId;
  }
  if (kind === "currency") {
    signed.currency = "eur";
  }
  if (kind === "status") {
    signed.status = "open";
  }
  if (kind === "amount") {
    signed.amount_paid -= 1;
  }
  if (kind === "paid_at") {
    signed.status_transitions.paid_at! += 1;
  }
  if (kind === "created") {
    signed.created -= 1;
  }
  if (kind === "before_run") {
    event.created = scope.runStartedAtSeconds - 1;
  }
  if (kind === "after_observed") {
    event.created = evidence.wallObservedAtSeconds + 1;
  }
  if (kind === "fractional_wall") {
    event.created += 0.5;
  }
  expect(() => assertSandboxInvoiceEvent({ scope, event, invoice, expectedType: "invoice.paid", wallObservedAtSeconds: evidence.wallObservedAtSeconds }))
    .toThrow("sandbox_subscription_evidence:original_event_");
});

test("duplicate delivery validates the same raw event; duplicate collected event IDs do not prove another payment", () => {
  const { scope, evidence } = renewalFixture();
  const input = { scope, event: evidence.events[0], invoice: evidence.invoice, expectedType: "invoice.paid" as const,
    wallObservedAtSeconds: evidence.wallObservedAtSeconds };
  assertSandboxInvoiceEvent(input);
  assertSandboxInvoiceEvent(input);
  evidence.events.push(structuredClone(input.event));
  expect(() => assertSandboxRenewalProvider({ scope, evidence })).toThrow("original_event_missing");
});

test.each(["before_creation", "before_coverage", "at_coverage_end", "after_clock"])("provider paid time %s is refused within its own time domain", (kind) => {
  const { scope, evidence } = renewalFixture();
  if (kind === "before_creation") {
    evidence.invoice.created = evidence.lines[0].period.start + 10;
    eventInvoice(evidence.events[0]).created = evidence.invoice.created;
  }
  if (kind === "before_coverage") {
    evidence.invoice.created = evidence.lines[0].period.start - 10;
    eventInvoice(evidence.events[0]).created = evidence.invoice.created;
  }
  const paidAt = kind === "before_creation" ? evidence.invoice.created - 1
    : kind === "before_coverage" ? evidence.lines[0].period.start - 1
    : kind === "at_coverage_end" ? evidence.lines[0].period.end : evidence.clock.frozen_time + 1;
  evidence.invoice.status_transitions.paid_at = paidAt;
  eventInvoice(evidence.events[0]).status_transitions.paid_at = paidAt;
  expect(() => assertSandboxRenewalProvider({ scope, evidence })).toThrow("sandbox_subscription_evidence:");
});

function eventInvoice(event: Stripe.Event): Stripe.Invoice {
  if (event.data.object.object !== "invoice") {
    throw new Error("invoice_fixture_required");
  }
  return event.data.object;
}

test("expanded first500/discount63/cash437 and renewal500 have independent complete monetary identities", () => {
  const { scope, evidence } = renewalFixture({ discountedFirst: true });
  assertSandboxRenewalProvider({ scope, evidence });
  expect(evidence.origin.invoice.total_discount_amounts).toEqual([{ amount: 63, discount: "di_first" }]);
  expect(evidence.firstCash.cashPaidMinor).toBe(437);
  expect(evidence.invoice.discounts).toEqual([]);
  expect(evidence.renewalCash.cashPaidMinor).toBe(500);
});

test.each(["unexpanded", "missing", "coupon_missing", "owner", "cash_amount"])("discounted first payment refuses %s evidence", (kind) => {
  const { scope, evidence } = renewalFixture({ discountedFirst: true });
  const invoice = evidence.origin.invoice;
  const line = evidence.origin.lines[0];
  if (kind === "unexpanded") {
    invoice.discounts = ["di_first"];
    line.discount_amounts = [{ amount: 63, discount: "di_first" }];
  }
  if (kind === "missing") {
    invoice.discounts = [];
    line.discount_amounts = [];
  }
  if (kind === "coupon_missing") {
    for (const discount of [...invoice.discounts, ...line.discount_amounts!.map((amount) => amount.discount)]) {
      if (typeof discount !== "string") {
        discount.source.coupon = null;
      }
    }
  }
  if (kind === "owner") {
    invoice.customer = "cus_foreign";
  }
  if (kind === "cash_amount") {
    evidence.firstCash.cashPaidMinor = 438;
  }
  expect(() => assertSandboxRenewalProvider({ scope, evidence })).toThrow("sandbox_subscription_evidence:");
});
