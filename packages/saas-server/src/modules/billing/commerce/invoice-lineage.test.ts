/** @aiPurpose Pin original invoice proof and cross-object lineage independently of delivery ordering. */
import { expect, test } from "vitest";
import { stripeCheckoutSession, stripeInvoice } from "@xsaas/app/tests/fixtures/stripe-money.ts";
import { assertInvoiceLineage, requireOriginalInvoiceId } from "./invoice-lineage";

test("a subscription's original invoice ID is never inferred from its latest paid invoice", () => {
  expect(requireOriginalInvoiceId({ invoice: "in_original" })).toBe("in_original");
  expect(requireOriginalInvoiceId({ invoice: stripeInvoice({ id: "in_original" }) })).toBe("in_original");
  expect(() => requireOriginalInvoiceId({ invoice: null })).toThrow("original_invoice_missing");
});

test.each(["in_original", "in_renewal"])("%s accepts the same proven original lineage without rewriting the original invoice ID", (id) => {
  const original = stripeInvoice({ id: "in_original" });
  const invoice = stripeInvoice({ id });
  const session = stripeCheckoutSession({ invoice: original.id, mode: "subscription", subscription: "sub_fixture" });
  expect(() => assertInvoiceLineage({ session, invoice, original })).not.toThrow();
  expect(requireOriginalInvoiceId(session)).toBe("in_original");
});

test.each([
  { name: "missing original proof", session: stripeCheckoutSession({ invoice: null, mode: "subscription", subscription: "sub_fixture" }) },
  { name: "payment Session", session: stripeCheckoutSession({ invoice: "in_original", subscription: "sub_fixture" }) },
  { name: "missing buyer", session: stripeCheckoutSession({ invoice: "in_original", mode: "subscription", subscription: "sub_fixture", customer: null }) },
  { name: "missing subscription", session: stripeCheckoutSession({ invoice: "in_original", mode: "subscription" }) },
  { name: "another original invoice", original: stripeInvoice({ id: "in_other" }) },
  { name: "renewal buyer", invoice: stripeInvoice({ id: "in_renewal", customer: "cus_other" }) },
  { name: "original buyer", original: stripeInvoice({ id: "in_original", customer: "cus_other" }) },
  { name: "renewal mode", invoice: stripeInvoice({ id: "in_renewal", livemode: true }) },
  { name: "original mode", original: stripeInvoice({ id: "in_original", livemode: true }) },
  { name: "renewal subscription", invoice: stripeInvoice({ id: "in_renewal", parent: null }) },
  { name: "original subscription", original: stripeInvoice({ id: "in_original", parent: null }) },
])("rejects $name instead of making a new once-credit anniversary", ({ session, invoice, original }) => {
  expect(() => assertInvoiceLineage({
    session: session ?? stripeCheckoutSession({ invoice: "in_original", mode: "subscription", subscription: "sub_fixture" }),
    invoice: invoice ?? stripeInvoice({ id: "in_renewal" }),
    original: original ?? stripeInvoice({ id: "in_original" }),
  })).toThrow();
});
