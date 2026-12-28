/** @aiPurpose Pin rate authority and quota rollover invariants without mocking billing I/O. */
import { expect, test } from "vitest";
import { hasRequiredFeatures, selectMeterAuthority, selectUsageCharges } from "./usage-policy";
import type { UsageQuote } from "../catalog/contracts";
import type { EffectiveEntitlement } from "../entitlements/contracts";
import type { BalanceSummary } from "../ledger/contracts";

const ref = { id: "reference.operation-meter", revision: 1 };
const quota = { id: "reference.monthly-operations", revision: 1 };
const quote: UsageQuote = {
  meter: ref, usage: 4, usageUnit: "operation", requiredFeatures: [],
  charges: [{ kind: "period_quota", definition: quota, unit: "operation", amount: 4, period: { interval: "month", anchor: "calendar_utc" } }],
};

function balance({ start, end }: { start: number; end: number }): BalanceSummary {
  return { kind: "period_quota", definition: quota, unit: "operation", available: 100, held: 0, consumed: 0, nextExpiry: end, period: { start, end } };
}

test("feature admission requires enabled exact contributing revisions and all requested abilities", () => {
  const feature = { id: "operation-access", revision: 1 };
  const entitlement: EffectiveEntitlement = { ref: { ...feature, revision: 2 }, definitions: [feature], kind: "feature", amount: 1, grantIds: [] };
  expect(hasRequiredFeatures({ required: [], entitlements: [] })).toBe(true);
  expect(hasRequiredFeatures({ required: [feature], entitlements: [entitlement] })).toBe(true);
  expect(hasRequiredFeatures({ required: [{ ...feature, revision: 2 }], entitlements: [entitlement] })).toBe(false);
  expect(hasRequiredFeatures({ required: [feature], entitlements: [{ ...entitlement, amount: 0 }] })).toBe(false);
  expect(hasRequiredFeatures({ required: [feature], entitlements: [{ ...entitlement, kind: "capacity" }] })).toBe(false);
  expect(hasRequiredFeatures({ required: [feature, { id: "other-access", revision: 1 }], entitlements: [entitlement] })).toBe(false);
});

test("manual grants can use a registered exact default, while an active contract pins its original rate", () => {
  expect(selectMeterAuthority({ meter: ref, registered: [ref], selected: [] })).toEqual({ allowed: true });
  const contract = { ...ref, revision: 2 };
  expect(selectMeterAuthority({ meter: ref, registered: [ref], selected: [contract] })).toEqual({ allowed: false, code: "meter_unavailable" });
  expect(selectMeterAuthority({ meter: contract, registered: [ref], selected: [contract] })).toEqual({ allowed: true });
  expect(selectMeterAuthority({ meter: ref, registered: [ref], selected: [ref, contract] })).toEqual({ allowed: false, code: "meter_ambiguous" });
  expect(selectMeterAuthority({ meter: contract, registered: [ref], selected: [ref, contract] })).toEqual({ allowed: false, code: "meter_ambiguous" });
});

test("admission selects the sole active trusted quota window and refuses ambiguity", () => {
  const past = balance({ start: 0, end: 10 });
  const active = balance({ start: 10, end: 20 });
  expect(selectUsageCharges({ quote, balances: [past, active], now: 15 })).toEqual({
    ok: true, value: [{ kind: "period_quota", definition: quota, unit: "operation", amount: 4, period: active.period }],
  });
  expect(selectUsageCharges({ quote, balances: [active, balance({ start: 11, end: 21 })], now: 15 })).toEqual({ ok: false, code: "quota_period_ambiguous" });
  expect(selectUsageCharges({ quote, balances: [past], now: 15 })).toEqual({ ok: false, code: "quota_period_unavailable" });
});

test("settlement after rollover keeps the admitted window and supports no-charge operations", () => {
  const pinned = { kind: "period_quota" as const, definition: quota, unit: "operation", amount: 8, period: { start: 0, end: 10 } };
  const result = selectUsageCharges({ quote, balances: [balance({ start: 10, end: 20 })], pinned: [pinned], now: 15 });
  expect(result).toEqual({ ok: true, value: [{ ...pinned, amount: 4 }] });
  expect(selectUsageCharges({ quote: { ...quote, charges: [] }, balances: [], now: 15 })).toEqual({ ok: true, value: [] });
});
