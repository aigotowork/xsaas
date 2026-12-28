import { describe, expect, it } from "vitest";

import { selectConfirmedInvoiceAmount, selectNativeCommerceLines, selectRefundInvoiceAllocation } from "./provider-facts";

describe("commerce provider fact selectors", () => {
  it("sums unique confirmed Stripe invoice payments independent of provider order", () => {
    const payment = { id: "inpay_aa", invoiceId: "in_123", currency: "USD", status: "paid", kind: "payment_intent", amountMinor: 700 };
    expect(selectConfirmedInvoiceAmount({
      invoiceId: "in_123", currency: "USD", invoiceAmountMinor: 1000, complete: true,
      payments: [payment, { ...payment, amountMinor: 700 }, { ...payment, id: "inpay_bb", amountMinor: 300 }],
    })).toBe(1000);
    expect(selectConfirmedInvoiceAmount({
      invoiceId: "in_123", currency: "USD", invoiceAmountMinor: 1000, complete: true,
      payments: [{ ...payment, id: "inpay_bb", amountMinor: 300 }, payment],
    })).toBe(1000);
  });

  it("refuses incomplete, external, mismatched, zero, or conflicting invoice payments", () => {
    const payment = { id: "inpay_aa", invoiceId: "in_123", currency: "USD", status: "paid", kind: "payment_intent", amountMinor: 1000 };
    expect(selectConfirmedInvoiceAmount({ invoiceId: "in_123", currency: "USD", invoiceAmountMinor: 1000, complete: false, payments: [payment] })).toBeNull();
    expect(selectConfirmedInvoiceAmount({ invoiceId: "in_123", currency: "USD", invoiceAmountMinor: 1000, complete: true, payments: [{ ...payment, kind: "payment_record" }] })).toBeNull();
    expect(selectConfirmedInvoiceAmount({ invoiceId: "in_123", currency: "USD", invoiceAmountMinor: 1000, complete: true, payments: [{ ...payment, amountMinor: 0 }] })).toBeNull();
    expect(selectConfirmedInvoiceAmount({ invoiceId: "in_123", currency: "USD", invoiceAmountMinor: 1000, complete: true, payments: [payment, { ...payment, amountMinor: 900 }] })).toBeNull();
    expect(selectConfirmedInvoiceAmount({ invoiceId: "in_123", currency: "USD", invoiceAmountMinor: 1200, complete: true, payments: [payment] })).toBeNull();
  });

  it("maps complete provider line collections by trusted native binding", () => {
    const lines = [
      { id: "il_bb", productId: "prod_1", priceId: "price_1", quantity: 2, currency: "USD", amountMinor: 600, proration: false },
      { id: "il_aa", productId: "prod_1", priceId: "price_1", quantity: 1, currency: "USD", amountMinor: 300, proration: false },
    ];
    expect(selectNativeCommerceLines({ binding: { productId: "prod_1", priceId: "price_1" }, itemId: "starter-r1", currency: "USD", complete: true, lines }))
      .toEqual([
        { lineKey: "il_bb", itemId: "starter-r1", quantity: 2 },
        { lineKey: "il_aa", itemId: "starter-r1", quantity: 1 },
      ]);
    expect(selectNativeCommerceLines({ binding: { productId: "prod_1", priceId: "price_1" }, itemId: "starter-r1", currency: "USD", complete: false, lines })).toBeNull();
    expect(selectNativeCommerceLines({ binding: { productId: "prod_1", priceId: "price_1" }, itemId: "starter-r1", currency: "USD", complete: true, lines: [...lines, { ...lines[0], priceId: "price_unknown" }] })).toBeNull();
    expect(selectNativeCommerceLines({ binding: { productId: "prod_1", priceId: "price_1" }, itemId: "starter-r1", currency: "USD", complete: true, lines: [{ ...lines[0], proration: true }] })).toBeNull();
  });

  it("refuses to assign one charge refund to several invoices or incomplete allocations", () => {
    const payment = { invoiceId: "in_original", status: "paid", amountMinor: 1000 };
    expect(selectRefundInvoiceAllocation({ payments: [payment, payment], complete: true })).toBe("in_original");
    expect(selectRefundInvoiceAllocation({ payments: [payment], complete: false })).toBeNull();
    expect(selectRefundInvoiceAllocation({ payments: [payment, { ...payment, invoiceId: "in_other" }], complete: true })).toBeNull();
    expect(selectRefundInvoiceAllocation({ payments: [{ ...payment, status: "open" }], complete: true })).toBeNull();
  });
});
