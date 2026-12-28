/** @aiPurpose Verify investigation navigation preserves scope and binds cursors to an unchanged time window. */
import { describe, expect, it } from "vitest";
import { commerceFulfillmentQuery, commerceHref, commerceMoney, commercePurchaseQuery, commerceQuery, commerceReturnTo, commerceSearch } from "./commerce-presentation";

describe("commerce investigation URL state", () => {
  it("freezes default dates and retains filters when changing only one detail cursor", () => {
    const query = commerceSearch({ query: { actorEmail: "buyer@example.test", paymentCursor: "payment", fulfillmentCursor: "effects" }, now: Date.UTC(2026, 9, 30) });
    const href = commerceHref({ pathname: "/admin/billing/purchases/purchase", query, changes: { paymentCursor: "next" } });
    const next = commerceSearch({ query: Object.fromEntries(new URL(href, "https://example.test").searchParams), now: Date.UTC(2026, 10, 1) });
    expect(next.from).toBe(query.from);
    expect(next.until).toBe(query.until);
    expect(next.paymentCursor).toBe("next");
    expect(next.fulfillmentCursor).toBe("effects");
    expect(next.actorEmail).toBe("buyer@example.test");
  });

  it("distinguishes a workspace with resources from its exact base target", () => {
    const query = commerceSearch({ query: { workspaceId: "workspace", includeResources: "true" } });
    expect(commerceQuery(query).scope).toEqual({ kind: "workspace", workspaceId: "workspace", includeResources: true });
    expect(commerceQuery({ ...query, scope: "target" }).scope).toEqual({ kind: "target", target: { workspaceId: "workspace" } });
    expect(commerceQuery({ ...query, resourceKind: "project", resourceId: "resource" }).scope).toEqual({ kind: "target", target: { workspaceId: "workspace", resource: { kind: "project", id: "resource" } } });
  });

  it("requires full provider scope and paired fixed revisions", () => {
    const query = commerceSearch({ query: { providerId: "in_invoice" } });
    expect(() => commercePurchaseQuery(query)).toThrow();
    expect(commercePurchaseQuery({ ...query, providerKind: "invoice", accountId: "acct_account", mode: "test" }).provider).toEqual({ provider: "stripe", id: "in_invoice", kind: "invoice", accountId: "acct_account", mode: "test" });
    expect(() => commercePurchaseQuery({ ...commerceSearch({ query: {} }), productId: "product" })).toThrow();
  });

  it("preserves due-time semantics and rejects malformed resource/date filters", () => {
    const query = commerceSearch({ query: { timeField: "dueAt", status: "scheduled" } });
    expect(commerceFulfillmentQuery(query).timeField).toBe("dueAt");
    expect(() => commerceQuery({ ...query, resourceKind: "project" })).toThrow();
    expect(() => commerceQuery({ ...query, until: "bad-date" })).toThrow();
  });

  it("allows exact-object history without silently hiding older attempts or future plans", () => {
    const query = commerceSearch({ query: { purchaseId: "purchase" }, defaultWindow: false });
    expect(commerceQuery(query).time).toBeUndefined();
    expect(() => commerceQuery({ ...query, from: "2026-10-01T00:00:00Z" })).toThrow();
  });

  it("formats currencies with zero, two and three minor fraction digits", () => {
    expect(commerceMoney({ amountMinor: 1234, currency: "usd", locale: "en" })).toContain("12.34");
    expect(commerceMoney({ amountMinor: 1234, currency: "jpy", locale: "en" })).toContain("1,234");
    expect(commerceMoney({ amountMinor: 1234, currency: "kwd", locale: "en" })).toContain("1.234");
    expect(commerceMoney({ amountMinor: 500, currency: "isk", locale: "en" })).toMatch(/ISK\s+5$/);
    expect(commerceMoney({ amountMinor: 500, currency: "ugx", locale: "en" })).toMatch(/UGX\s+5$/);
  });

  it("retains a complete internal return URL while rejecting outside and traversal paths", () => {
    const href = "/admin/billing/fulfillments?status=blocked&cursor=original&resourceId=resource";
    expect(commerceReturnTo(href)).toBe(href);
    expect(commerceReturnTo("/admin/billing?status=blocked")).toBe("/admin/billing?status=blocked");
    for (const value of ["https://example.test/admin/billing/purchases", "//example.test/admin/billing/purchases", "/admin/billing/../../settings", "/admin/billing/%2e%2e/%2e%2e/settings", "/admin/billing/\\example.test", "/admin/billing/%5cexample", "/admin/billing-invalid/records"]) {
      expect(commerceReturnTo(value)).toBeUndefined();
    }
  });
});
