import { describe, expect, it } from "vitest";
import { combineGrantAmounts } from "../amounts";

describe("shared grant arithmetic", () => {
  it("selects the largest base and sums all additions independently of input order", () => {
    const effects = [{ mode: "base" as const, amount: 100 }, { mode: "add" as const, amount: 5 }, { mode: "base" as const, amount: 200 }, { mode: "add" as const, amount: 10 }];
    expect(combineGrantAmounts({ effects })).toBe(215);
    expect(combineGrantAmounts({ effects: effects.toReversed() })).toBe(215);
    expect(combineGrantAmounts({ effects: [] })).toBe(0);
  });

  it("fails before integer precision loss and enforces explicit unit bounds", () => {
    expect(() => combineGrantAmounts({ effects: [{ mode: "base", amount: Number.MAX_SAFE_INTEGER }, { mode: "add", amount: 1 }] })).toThrow("catalog_amount_exceeds_unit");
    expect(() => combineGrantAmounts({ effects: [{ mode: "base", amount: 5 }, { mode: "add", amount: 6 }], maximum: 10 })).toThrow("catalog_amount_exceeds_unit");
    expect(() => combineGrantAmounts({ effects: [{ mode: "base", amount: -1 }] })).toThrow("catalog_integer_out_of_bounds");
    expect(() => combineGrantAmounts({ effects: [{ mode: "add", amount: 0.5 }] })).toThrow("catalog_integer_out_of_bounds");
  });
});
