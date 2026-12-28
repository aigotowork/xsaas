/** @aiPurpose Model exact quota rollover and immutable settlement windows through the native usage policy. */
import { describe, expect, test } from "vitest";
import { selectUsageCharges } from "./usage-policy";
import type { UsageQuote } from "../catalog/contracts";
import type { BalanceCharge, BalanceSummary } from "../ledger/contracts";

const QUOTA = { id: "billing-state.quota", revision: 1 };
const QUOTE: UsageQuote = {
  meter: { id: "billing-state.meter", revision: 1 }, usage: 3, usageUnit: "operation", requiredFeatures: [],
  charges: [{ kind: "period_quota", definition: QUOTA, unit: "operation", amount: 3, period: { interval: "month", anchor: "calendar_utc" } }],
};
const PINNED: BalanceCharge = { kind: "period_quota", definition: QUOTA, unit: "operation", amount: 8, period: { start: 10, end: 20 } };

describe("billing state usage policy boundaries", () => {
  test.each([
    { now: 9, period: null },
    { now: 10, period: { start: 10, end: 20 } },
    { now: 19, period: { start: 10, end: 20 } },
    { now: 20, period: { start: 20, end: 30 } },
    { now: 29, period: { start: 20, end: 30 } },
    { now: 30, period: null },
  ])("PB-BU-01 fresh admission uses half-open windows at $now", ({ now, period }) => {
    const balances = [balance({ period: { start: 10, end: 20 } }), balance({ period: { start: 20, end: 30 } })];
    expect(selectUsageCharges({ quote: QUOTE, balances, now })).toEqual(period
      ? { ok: true, value: [{ ...PINNED, amount: QUOTE.usage, period }] }
      : { ok: false, code: "quota_period_unavailable" });
  });

  test.each([19, 20, 29, 30])("PB-BU-02 settlement keeps the admitted period at $now", (now) => {
    const balances = [balance({ period: { start: 20, end: 30 } }), balance({ period: { start: 20, end: 40 } })];
    const pinned = [structuredClone(PINNED)];
    const original = structuredClone({ quote: QUOTE, balances, pinned });
    expect(selectUsageCharges({ quote: QUOTE, balances, pinned, now })).toEqual({
      ok: true, value: [{ ...PINNED, amount: QUOTE.usage }],
    });
    expect({ quote: QUOTE, balances, pinned }).toEqual(original);
  });

  test.each([
    { label: "empty snapshot", pinned: [], code: "quota_period_unavailable" },
    { label: "other revision", pinned: [{ ...PINNED, definition: { ...QUOTA, revision: 2 } }], code: "quota_period_unavailable" },
    { label: "other definition", pinned: [{ ...PINNED, definition: { ...QUOTA, id: "other" } }], code: "quota_period_unavailable" },
    { label: "other unit", pinned: [{ ...PINNED, unit: "other" }], code: "quota_period_unavailable" },
    { label: "credit only", pinned: [{ ...PINNED, kind: "credit" as const }], code: "quota_period_unavailable" },
    { label: "missing window", pinned: [{ ...PINNED, period: undefined }], code: "quota_period_unavailable" },
    { label: "duplicate snapshot", pinned: [PINNED, PINNED], code: "quota_period_ambiguous" },
    { label: "two windows", pinned: [PINNED, { ...PINNED, period: { start: 20, end: 30 } }], code: "quota_period_ambiguous" },
  ])("PB-BU-03 settlement refuses $label without falling back to current balances", ({ pinned, code }) => {
    expect(selectUsageCharges({ quote: QUOTE, balances: [balance({})], pinned, now: 25 })).toEqual({ ok: false, code });
  });

  test.each([
    { label: "revision", overrides: { definition: { ...QUOTA, revision: 2 } } },
    { label: "definition", overrides: { definition: { ...QUOTA, id: "other" } } },
    { label: "unit", overrides: { unit: "other" } },
    { label: "kind", overrides: { kind: "credit" as const } },
    { label: "window", overrides: { period: undefined } },
  ])("PB-BU-04 admission requires the exact quota $label", ({ overrides }) => {
    expect(selectUsageCharges({ quote: QUOTE, balances: [balance(overrides)], now: 25 })).toEqual({
      ok: false, code: "quota_period_unavailable",
    });
  });

  test("PB-BU-05 window selection does not invent a different period when its balance is depleted", () => {
    const depleted = balance({ available: 0, held: 7, consumed: 3 });
    expect(selectUsageCharges({ quote: QUOTE, balances: [depleted], now: 25 })).toEqual({
      ok: true, value: [{ ...PINNED, amount: QUOTE.usage, period: depleted.period }],
    });
  });

  test.each([
    { label: "both quota dimensions", includeSecond: true },
    { label: "missing second quota", includeSecond: false },
  ])("PB-BU-06 mixed charge decision with $label", ({ includeSecond }) => {
    const credit = { kind: "credit" as const, definition: { id: "billing-state.credit", revision: 1 }, unit: "credit", amount: 2 };
    const secondDefinition = { id: "billing-state.storage", revision: 1 };
    const secondQuota = { kind: "period_quota" as const, definition: secondDefinition, unit: "byte", amount: 4,
      period: { interval: "month" as const, anchor: "calendar_utc" as const } };
    const quote: UsageQuote = { ...QUOTE, charges: [credit, ...QUOTE.charges, secondQuota] };
    const first = balance({ period: { start: 10, end: 20 } });
    const second = balance({ definition: secondDefinition, unit: "byte", period: { start: 15, end: 25 } });
    const balances = includeSecond ? [second, first] : [first];
    const original = structuredClone({ quote, balances });
    expect(selectUsageCharges({ quote, balances, now: 18 })).toEqual(includeSecond ? {
      ok: true, value: [credit, { ...PINNED, amount: QUOTE.usage }, { ...secondQuota, period: second.period }],
    } : { ok: false, code: "quota_period_unavailable" });
    expect({ quote, balances }).toEqual(original);
  });
});

function balance(overrides: Partial<BalanceSummary>): BalanceSummary {
  return { kind: "period_quota", definition: QUOTA, unit: "operation", available: 10, held: 0, consumed: 0,
    nextExpiry: 30, period: { start: 20, end: 30 }, ...overrides };
}
