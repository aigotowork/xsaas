/** @aiPurpose Pin finite promise boundaries, stable occurrence identities and delayed recovery semantics. */
import { describe, expect, test } from "vitest";
import { MAX_PROMOTION_OCCURRENCES, planRewardOccurrences } from "./planning";
import type { PromotionRewardTerms, PromotionSchedule } from "../contracts";

const ANCHOR = Date.UTC(2028, 0, 31, 12, 34, 56, 789);
const DAY = 86_400_000;
const REWARD: PromotionRewardTerms = { packageRef: { id: "fixture-reward", revision: 2 }, quantity: 3, budgetUnits: 60, delaySeconds: 0, validitySeconds: 172800 };

describe("finite promotion reward plan", () => {
  test("PB-WELCOME-02: seven daily twenties reserve exactly 140 with seven original two-day windows", () => {
    const input = { claimId: "welcome-seven", reward: { ...REWARD, quantity: 20, budgetUnits: 20 }, anchor: ANCHOR,
      schedule: { interval: "day", every: 1, occurrences: 7 } as const };
    const result = planRewardOccurrences(input);
    expect(result.map((item) => [item.occurrence, item.occurrenceKey, item.startsAt, item.expiresAt, item.quantity, item.budgetUnits]))
      .toEqual([0, 1, 2, 3, 4, 5, 6].map((index) => [index, JSON.stringify(["welcome-seven", index]),
        ANCHOR + index * DAY, ANCHOR + (index + 2) * DAY, 20, 20]));
    expect(result.reduce((total, item) => total + item.quantity, 0)).toBe(140);
    expect(result.reduce((total, item) => total + item.budgetUnits, 0)).toBe(140);
    expect(planRewardOccurrences(input)).toEqual(result);
  });

  test("monthly occurrences retain Jan31 rather than drifting after February", () => {
    const result = plan({ schedule: { interval: "month", every: 1, occurrences: 4 } });
    expect(result.map((item) => new Date(item.startsAt).toISOString())).toEqual([
      "2028-01-31T12:34:56.789Z", "2028-02-29T12:34:56.789Z", "2028-03-31T12:34:56.789Z", "2028-04-30T12:34:56.789Z",
    ]);
    expect(plan({ schedule: { interval: "month", every: 1, occurrences: 4 } })).toEqual(result);
    expect(new Set(result.map((item) => item.occurrenceKey)).size).toBe(4);
  });

  test("yearly leap-day truncation returns to Feb29 in the next leap year", () => {
    const result = planRewardOccurrences({ claimId: "leap", reward: REWARD, anchor: Date.UTC(2028, 1, 29), schedule: { interval: "year", every: 1, occurrences: 5 } });
    expect(result.map((item) => new Date(item.startsAt).getUTCDate())).toEqual([29, 28, 28, 28, 29]);
  });

  test.each(["day", "week"] as const)("%s cadence has exact UTC intervals across DST", (interval) => {
    const result = plan({ schedule: { interval, every: 2, occurrences: 3 } });
    expect(result.map((item) => item.startsAt - ANCHOR)).toEqual([0, 2 * DAY * (interval === "week" ? 7 : 1), 4 * DAY * (interval === "week" ? 7 : 1)]);
  });

  test("eligibility cutoff excludes its boundary without shortening each credit lifetime", () => {
    const result = plan({ schedule: { interval: "day", every: 1, occurrences: 7, endsAfterSeconds: 259200 }, eligibilityEndsAt: ANCHOR + 2 * DAY });
    expect(result).toHaveLength(2);
    expect(result[1].expiresAt).toBe(ANCHOR + 3 * DAY);
    expect(result[1]).toMatchObject({ packageRef: REWARD.packageRef, quantity: 3, budgetUnits: 60 });
  });

  test("one-time delayed trial retains original grant window on every recovery", () => {
    const input = { claimId: "once", reward: { ...REWARD, delaySeconds: 60 }, anchor: ANCHOR };
    expect(planRewardOccurrences(input)).toEqual([expect.objectContaining({ occurrence: 0, startsAt: ANCHOR + 60_000, expiresAt: ANCHOR + 60_000 + 2 * DAY })]);
    expect(planRewardOccurrences(input)).toEqual(planRewardOccurrences(input));
  });

  test("count and arithmetic bounds reject before any partial promise is returned", () => {
    expect(() => plan({ schedule: { interval: "day", every: 1, occurrences: MAX_PROMOTION_OCCURRENCES + 1 } })).toThrow("promotion_invalid_schedule");
    expect(() => plan({ schedule: { interval: "day", every: Number.MAX_SAFE_INTEGER, occurrences: 2 } })).toThrow("promotion_invalid_time");
    expect(() => planRewardOccurrences({ claimId: "overflow", reward: { ...REWARD, budgetUnits: Number.MAX_SAFE_INTEGER }, anchor: ANCHOR, schedule: { interval: "day", every: 1, occurrences: 2 } })).toThrow("promotion_budget_overflow");
  });

  test("the maximum finite promise persists every occurrence and its entire budget", () => {
    const result = plan({ schedule: { interval: "day", every: 1, occurrences: MAX_PROMOTION_OCCURRENCES } });
    expect(result).toHaveLength(120);
    expect(result[119]).toMatchObject({ occurrence: 119, startsAt: ANCHOR + 119 * DAY, expiresAt: ANCHOR + 121 * DAY });
    expect(result.reduce((total, item) => total + item.budgetUnits, 0)).toBe(7_200);
    expect(new Set(result.map((item) => item.occurrenceKey)).size).toBe(120);
  });

  test.each([-1, 0, 1])("delayed starts use the exclusive eligibility cutoff at offset %s ms", (offset) => {
    const result = planRewardOccurrences({ claimId: "delayed-cutoff", reward: { ...REWARD, delaySeconds: 60 }, anchor: ANCHOR,
      schedule: { interval: "day", every: 1, occurrences: 7 }, eligibilityEndsAt: ANCHOR + 60_000 + offset });
    expect(result).toHaveLength(offset > 0 ? 1 : 0);
    if (offset > 0) {
      expect(result[0].expiresAt).toBe(ANCHOR + 60_000 + 2 * DAY);
    }
  });

  test("a schedule cutoff can end enrollment before a later external cutoff", () => {
    const result = plan({ schedule: { interval: "day", every: 1, occurrences: 7, endsAfterSeconds: 86_400 }, eligibilityEndsAt: ANCHOR + 3 * DAY });
    expect(result).toEqual([expect.objectContaining({ occurrence: 0, startsAt: ANCHOR, expiresAt: ANCHOR + 2 * DAY })]);
  });

  test("zero budget and an absent asset expiry are valid fixed terms", () => {
    const result = planRewardOccurrences({ claimId: "zero-budget", reward: { packageRef: REWARD.packageRef, quantity: 1, budgetUnits: 0, delaySeconds: 0 }, anchor: ANCHOR });
    expect(result).toEqual([{ occurrence: 0, occurrenceKey: '["zero-budget",0]', packageRef: REWARD.packageRef,
      quantity: 1, budgetUnits: 0, startsAt: ANCHOR, expiresAt: null }]);
  });

  test("invalid money-like quantities, timestamps and windows cannot enter a promise", () => {
    for (const reward of [{ ...REWARD, quantity: 0 }, { ...REWARD, quantity: 1.5 }, { ...REWARD, validitySeconds: 0 }, { ...REWARD, delaySeconds: -1 }]) {
      expect(() => planRewardOccurrences({ claimId: "invalid", reward, anchor: ANCHOR })).toThrow("promotion_invalid_reward_terms");
    }
    expect(() => planRewardOccurrences({ claimId: "invalid", reward: REWARD, anchor: NaN })).toThrow("promotion_invalid_time");
    expect(plan({ eligibilityEndsAt: ANCHOR })).toEqual([]);
  });
});

function plan(input: { schedule?: PromotionSchedule; eligibilityEndsAt?: number }) {
  return planRewardOccurrences({ claimId: "claim", reward: REWARD, anchor: ANCHOR, ...input });
}
