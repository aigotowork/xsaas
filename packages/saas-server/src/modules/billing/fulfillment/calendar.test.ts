import { describe, expect, test } from "vitest";
import { anchoredBoundary, coveredCycles } from "./calendar";

describe("paid monthly coverage", () => {
  test("keeps original month-end anniversary after February", () => {
    const anchor = Date.UTC(2024, 0, 31, 14, 15);
    expect(anchoredBoundary({ anchor, interval: "month", offset: 1 })).toBe(Date.UTC(2024, 1, 29, 14, 15));
    expect(anchoredBoundary({ anchor, interval: "month", offset: 2 })).toBe(Date.UTC(2024, 2, 31, 14, 15));
    const cycles = coveredCycles({ anchor, coverageStart: anchor, coverageEnd: Date.UTC(2025, 0, 31, 14, 15), interval: "month" });
    expect(cycles).toHaveLength(12);
    expect(cycles[11].end).toBe(Date.UTC(2025, 0, 31, 14, 15));
  });

  test("leap-day yearly anchors return to leap day", () => {
    const anchor = Date.UTC(2024, 1, 29);
    expect(anchoredBoundary({ anchor, interval: "year", offset: 1 })).toBe(Date.UTC(2025, 1, 28));
    expect(anchoredBoundary({ anchor, interval: "year", offset: 4 })).toBe(Date.UTC(2028, 1, 29));
  });

  test("does not issue a full cycle for partial prorated coverage", () => {
    expect(coveredCycles({ anchor: Date.UTC(2024, 0, 31), coverageStart: Date.UTC(2024, 1, 15), coverageEnd: Date.UTC(2024, 2, 15), interval: "month" })).toEqual([]);
  });

  test("rejects unbounded and inverted coverage", () => {
    expect(() => coveredCycles({ anchor: 0, coverageStart: 10, coverageEnd: 1, interval: "month" })).toThrow("invalid_coverage");
  });
});
