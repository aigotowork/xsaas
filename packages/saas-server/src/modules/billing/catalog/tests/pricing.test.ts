import { describe, expect, it } from "vitest";

import { calculateMeterAmount, quoteProduct, quoteUsage } from "../pricing";
import { createCatalogRegistry } from "../registry";
import { fixture, meter, ref } from "./fixtures";

describe("integer pricing", () => {
  it.each([
    { strategy: { kind: "flat" as const, amount: 7 }, usage: 0, expected: 0 },
    { strategy: { kind: "flat" as const, amount: 7 }, usage: 500, expected: 7 },
    { strategy: { kind: "per_unit" as const, amount: 7 }, usage: 3, expected: 21 },
    { strategy: { kind: "block" as const, amount: 7, size: 100 }, usage: 100, expected: 7 },
    { strategy: { kind: "block" as const, amount: 7, size: 100 }, usage: 101, expected: 14 },
    { strategy: { kind: "block" as const, amount: 7, size: 100 }, usage: 0, expected: 0 },
  ])("calculates $strategy.kind for $usage", ({ strategy, usage, expected }) => {
    expect(calculateMeterAmount({ strategy, usage, maximum: 100 })).toBe(expected);
  });

  it("rejects fractional, negative and unsafe usage and bounds every product total", () => {
    const registry = createCatalogRegistry(fixture());
    for (const usage of [-1, 0.25, Number.MAX_SAFE_INTEGER + 1, 10_001]) {
      expect(() => quoteUsage({ registry, meter: ref("export.meter"), usage })).toThrow("catalog_integer_out_of_bounds");
    }
    expect(quoteProduct({ registry, product: ref("service-monthly"), quantity: 10 }).amountMinor).toBe(1_990);
    expect(() => quoteProduct({ registry, product: ref("service-monthly"), quantity: -1 })).toThrow();
    expect(() => calculateMeterAmount({ strategy: { kind: "per_unit", amount: Number.MAX_SAFE_INTEGER }, usage: 2, maximum: Number.MAX_SAFE_INTEGER })).toThrow("catalog_amount_exceeds_unit");
  });

  it("pins quote to its exact original calculation revision", () => {
    const document = fixture();
    document.meters.push({ ...meter({ strategy: { kind: "flat", amount: 50 } }), revision: 2 });
    const registry = createCatalogRegistry(document);
    expect(quoteUsage({ registry, meter: ref("export.meter"), usage: 3 })).toMatchObject({ meter: ref("export.meter"), charges: [{ amount: 9, definition: ref("tokens"), unit: "token" }] });
    expect(quoteUsage({ registry, meter: { id: "export.meter", revision: 2 }, usage: 3 }).charges[0].amount).toBe(50);
  });
});

describe("general meter debits", () => {
  it("supports quota-only meters without a wallet, mixed charges and feature-only meters", () => {
    const document = fixture();
    document.meters[0].usageUnit.maximum = 100;
    document.meters[0].debits = [{ kind: "period_quota", entitlement: ref("messages.monthly"), strategy: { kind: "per_unit", amount: 1 } }];
    let registry = createCatalogRegistry(document);
    expect(quoteUsage({ registry, meter: ref("export.meter"), usage: 3 }).charges).toEqual([{ kind: "period_quota", definition: ref("messages.monthly"), unit: "message", amount: 3, period: { interval: "month", anchor: "calendar_utc" } }]);
    document.meters[0].debits.push({ kind: "credit", wallet: ref("tokens"), strategy: { kind: "block", size: 2, amount: 5 } });
    registry = createCatalogRegistry(document);
    expect(quoteUsage({ registry, meter: ref("export.meter"), usage: 3 }).charges.map((charge) => charge.amount)).toEqual([3, 10]);
    document.meters[0].debits = [];
    document.wallets = [];
    document.packages = [];
    document.products = [];
    document.sales = [];
    registry = createCatalogRegistry(document);
    expect(quoteUsage({ registry, meter: ref("export.meter"), usage: 3 })).toMatchObject({ charges: [], requiredFeatures: [ref("export.access")] });
  });

  it("rejects duplicate debit balances and a capacity used as period quota", () => {
    const document = fixture();
    document.meters[0].debits.push(document.meters[0].debits[0]);
    expect(() => createCatalogRegistry(document)).toThrow("catalog_duplicate");
    document.meters[0].debits = [{ kind: "period_quota", entitlement: ref("storage.capacity"), strategy: { kind: "flat", amount: 1 } }];
    expect(() => createCatalogRegistry(document)).toThrow("catalog_meter_quota_mismatch");
  });
});
