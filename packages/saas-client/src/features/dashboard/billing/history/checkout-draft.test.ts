/** @aiPurpose Pin exact checkout recovery across failed responses, reloads, disabled admission and scope changes. */
import { describe, expect, it, vi } from "vitest";
import { DISCOUNT_RESOURCE_LIMITS } from "@xsaas/saas-server/modules/promotion/discounts/resources/limits.ts";
import { catalogCheckoutStorageKey, listCatalogCheckoutDrafts, prepareCatalogCheckoutDraft, readCatalogCheckoutDraft, type CatalogCheckoutScope } from "@xsaas/saas-client/features/dashboard/billing/history/checkout-draft.ts";

const scope: CatalogCheckoutScope = { userId: "owner", target: { workspaceId: "personal", resource: { kind: "project", id: "original" } }, productRef: { id: "product", revision: 1 } };

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    key: (index: number) => [...values.keys()][index] ?? null,
    get length() { return values.size; },
  };
}

describe("pinned catalog checkout request", () => {
  it("saves the full original business payload with optional case-sensitive code before submission", () => {
    const storage = memoryStorage();
    const result = prepareCatalogCheckoutDraft({ scope, storage, code: " Offer-AbC ", canStart: true, newRequestKey: () => "original-key" });
    expect(result).toEqual({ ok: true, command: {
      workspaceId: "personal", resource: { kind: "project", id: "original" }, productRef: { id: "product", revision: 1 },
      quantity: 1, requestKey: "original-key", discount: { code: "Offer-AbC" },
    } });
    expect(readCatalogCheckoutDraft({ scope, storage })).toEqual({ kind: "saved", command: result.ok && result.command });
  });

  it("leaves discount absent for a blank code so native automatic selection remains possible", () => {
    const result = prepareCatalogCheckoutDraft({ scope, storage: memoryStorage(), code: "  ", canStart: true, newRequestKey: () => "original-key" });
    expect(result.ok).toBe(true);
    expect(result.ok && result.command).not.toHaveProperty("discount");
  });

  it("replays the exact persisted code/key after response loss, refresh and new admission being disabled", () => {
    const storage = memoryStorage();
    const first = prepareCatalogCheckoutDraft({ scope, storage, code: "Original", canStart: true, newRequestKey: () => "original-key" });
    const rotate = vi.fn(() => "wrong-new-key");
    const retry = prepareCatalogCheckoutDraft({ scope: JSON.parse(JSON.stringify(scope)), storage, code: "Changed", canStart: false, newRequestKey: rotate });
    expect(retry).toEqual(first);
    expect(rotate).not.toHaveBeenCalled();
  });

  it("rejects a fresh disabled operation before allocating a request identity", () => {
    const allocate = vi.fn();
    expect(prepareCatalogCheckoutDraft({ scope, storage: memoryStorage(), code: "", canStart: false, newRequestKey: allocate })).toEqual({ ok: false, reason: "disabled" });
    expect(allocate).not.toHaveBeenCalled();
  });

  it.each([
    { ...scope, userId: "another-owner" },
    { ...scope, target: { workspaceId: "another-space" } },
    { ...scope, target: { ...scope.target, resource: { kind: "project", id: "different" } } },
    { ...scope, productRef: { id: "another-product", revision: 1 } },
    { ...scope, productRef: { id: "product", revision: 2 } },
  ])("keeps each account/target/resource/product revision separate: %j", (otherScope) => {
    const storage = memoryStorage();
    prepareCatalogCheckoutDraft({ scope, storage, code: "Original", canStart: true, newRequestKey: () => "original-key" });
    expect(readCatalogCheckoutDraft({ scope: otherScope, storage })).toEqual({ kind: "empty" });
  });

  it("recovers an archived product while excluding current offers and other accounts/targets", () => {
    const storage = memoryStorage();
    prepareCatalogCheckoutDraft({ scope, storage, code: "Original", canStart: true, newRequestKey: () => "original-key" });
    const current = { ...scope, productRef: { id: "product", revision: 2 } };
    prepareCatalogCheckoutDraft({ scope: current, storage, code: "", canStart: true, newRequestKey: () => "current-key" });
    const result = listCatalogCheckoutDrafts({ storage, userId: scope.userId, target: scope.target, excludeProducts: [current.productRef] });
    expect(result.commands.map((command) => command.requestKey)).toEqual(["original-key"]);
    expect(listCatalogCheckoutDrafts({ storage, userId: "other", target: scope.target, excludeProducts: [] }).commands).toEqual([]);
  });

  it("refuses corrupt or mismatched saved input instead of silently starting a different request", () => {
    const storage = memoryStorage();
    storage.setItem(catalogCheckoutStorageKey(scope), "broken-json");
    expect(prepareCatalogCheckoutDraft({ scope, storage, code: "New", canStart: true, newRequestKey: () => "new-key" })).toEqual({ ok: false, reason: "invalid" });
    expect(storage.getItem(catalogCheckoutStorageKey(scope))).toBe("broken-json");
    storage.setItem(catalogCheckoutStorageKey(scope), "x".repeat(20_000));
    expect(readCatalogCheckoutDraft({ scope, storage })).toEqual({ kind: "invalid" });
  });

  it("does not submit or fabricate a safe draft when browser persistence fails", () => {
    const storage = { ...memoryStorage(), setItem: () => { throw new Error("quota"); } };
    expect(prepareCatalogCheckoutDraft({ scope, storage, code: "", canStart: true, newRequestKey: () => "original-key" })).toEqual({ ok: false, reason: "unavailable" });
  });

  it("uses the canonical code bound", () => {
    expect(prepareCatalogCheckoutDraft({ scope, storage: memoryStorage(), code: "x".repeat(DISCOUNT_RESOURCE_LIMITS.codeLength + 1), canStart: true, newRequestKey: () => "original-key" })).toEqual({ ok: false, reason: "invalid" });
  });
});
