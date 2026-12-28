/** @aiPurpose Verify canonical quota refresh boundaries and finite grant clipping independently of calendar implementation. */
import { describe, expect, test } from "vitest";
import type { PeriodRule } from "../catalog/contracts";
import { quotaWindows } from "./calendar";

const PERIODS: PeriodRule[] = [
  { interval: "day", anchor: "calendar_utc" },
  { interval: "day", anchor: "subscription_start" },
  { interval: "month", anchor: "calendar_utc" },
  { interval: "month", anchor: "subscription_start" },
  { interval: "year", anchor: "calendar_utc" },
  { interval: "year", anchor: "subscription_start" },
];

describe("billing quota calendar boundaries", () => {
  test.each<WindowCase>([
    {
      name: "UTC days retain the leap day and clip both outer grants",
      period: { interval: "day", anchor: "calendar_utc" },
      anchor: "2024-02-28T08:09:10.250Z",
      boundaries: ["2024-02-28T00:00:00.000Z", "2024-02-29T00:00:00.000Z", "2024-03-01T00:00:00.000Z", "2024-03-02T00:00:00.000Z"],
      active: ["2024-02-28T23:59:59.999Z", "2024-02-29T00:00:00.000Z", "2024-03-01T00:00:00.000Z", "2024-03-01T00:00:00.001Z"],
    },
    {
      name: "subscription days keep time and milliseconds across leap day",
      period: { interval: "day", anchor: "subscription_start" },
      anchor: "2024-02-28T14:15:16.250Z",
      boundaries: ["2024-02-28T14:15:16.250Z", "2024-02-29T14:15:16.250Z", "2024-03-01T14:15:16.250Z", "2024-03-02T14:15:16.250Z"],
      active: ["2024-02-29T14:15:16.249Z", "2024-02-29T14:15:16.250Z", "2024-03-01T14:15:16.250Z", "2024-03-01T14:15:16.251Z"],
    },
    {
      name: "UTC days cross New Year without an extra grant at exact expiry",
      period: { interval: "day", anchor: "calendar_utc" },
      anchor: "2025-12-30T15:00:00.000Z",
      boundaries: ["2025-12-31T00:00:00.000Z", "2026-01-01T00:00:00.000Z", "2026-01-02T00:00:00.000Z"],
      active: ["2025-12-31T23:59:59.999Z", "2026-01-01T00:00:00.000Z", "2026-01-02T00:00:00.000Z"],
    },
    {
      name: "UTC leap February retains full month identity for a late grant",
      period: { interval: "month", anchor: "calendar_utc" },
      anchor: "2024-01-31T14:15:16.250Z",
      boundaries: ["2024-02-01T00:00:00.000Z", "2024-03-01T00:00:00.000Z", "2024-04-01T00:00:00.000Z"],
      active: ["2024-02-29T23:59:59.999Z", "2024-03-01T00:00:00.000Z", "2024-04-01T00:00:00.000Z"],
    },
    {
      name: "UTC common February refreshes on March 1 rather than Jan31 anniversary",
      period: { interval: "month", anchor: "calendar_utc" },
      anchor: "2026-01-31T14:15:16.250Z",
      boundaries: ["2026-02-01T00:00:00.000Z", "2026-03-01T00:00:00.000Z", "2026-04-01T00:00:00.000Z", "2026-05-01T00:00:00.000Z"],
      active: ["2026-02-15T12:00:00.000Z", "2026-03-01T00:00:00.000Z", "2026-04-01T00:00:00.000Z", "2026-04-01T00:00:00.001Z"],
    },
    {
      name: "Jan31 subscription restores March31 and April30 after common February",
      period: { interval: "month", anchor: "subscription_start" },
      anchor: "2026-01-31T14:15:16.250Z",
      boundaries: ["2026-01-31T14:15:16.250Z", "2026-02-28T14:15:16.250Z", "2026-03-31T14:15:16.250Z", "2026-04-30T14:15:16.250Z"],
      active: ["2026-02-28T14:15:16.249Z", "2026-02-28T14:15:16.250Z", "2026-03-31T14:15:16.250Z", "2026-04-30T14:15:16.250Z"],
    },
    {
      name: "late activation at leap February anniversary does not drift to March29",
      period: { interval: "month", anchor: "subscription_start" },
      anchor: "2024-01-31T14:15:16.250Z",
      boundaries: ["2024-02-29T14:15:16.250Z", "2024-03-31T14:15:16.250Z", "2024-04-30T14:15:16.250Z"],
      active: ["2024-02-29T14:15:16.250Z", "2024-03-31T14:15:16.250Z", "2024-04-15T12:00:00.000Z"],
    },
    {
      name: "Jan30 subscription clamps leap February and restores March30",
      period: { interval: "month", anchor: "subscription_start" },
      anchor: "2024-01-30T07:08:09.125Z",
      boundaries: ["2024-01-30T07:08:09.125Z", "2024-02-29T07:08:09.125Z", "2024-03-30T07:08:09.125Z"],
      active: ["2024-02-28T12:00:00.000Z", "2024-02-29T07:08:09.125Z", "2024-03-30T07:08:09.125Z"],
    },
    {
      name: "UTC years retain leap-year identity and clip the next January grant",
      period: { interval: "year", anchor: "calendar_utc" },
      anchor: "2023-07-31T14:15:16.250Z",
      boundaries: ["2023-01-01T00:00:00.000Z", "2024-01-01T00:00:00.000Z", "2025-01-01T00:00:00.000Z", "2026-01-01T00:00:00.000Z"],
      active: ["2023-12-31T23:59:59.999Z", "2024-01-01T00:00:00.000Z", "2025-01-01T00:00:00.000Z", "2025-01-01T00:00:00.001Z"],
    },
    {
      name: "Feb29 subscription years restore leap day and preserve subsecond time",
      period: { interval: "year", anchor: "subscription_start" },
      anchor: "2024-02-29T14:15:16.250Z",
      boundaries: ["2024-02-29T14:15:16.250Z", "2025-02-28T14:15:16.250Z", "2026-02-28T14:15:16.250Z", "2027-02-28T14:15:16.250Z", "2028-02-29T14:15:16.250Z", "2029-02-28T14:15:16.250Z"],
      active: ["2025-02-28T14:15:16.249Z", "2025-02-28T14:15:16.250Z", "2026-02-28T14:15:16.250Z", "2027-02-28T14:15:16.250Z", "2028-02-29T14:15:16.250Z", "2028-03-01T12:00:00.000Z"],
    },
  ])("$name", ({ anchor, period, boundaries, active }) => {
    const startsAt = instant(active[0]);
    const expiresAt = instant(active[active.length - 1]);
    const windows = quotaWindows({ anchor: instant(anchor), startsAt, expiresAt, period });
    const expected = boundaries.slice(0, -1).map((start, index) => ({
      start: instant(start),
      end: instant(boundaries[index + 1]),
      startsAt: instant(active[index]),
      expiresAt: instant(active[index + 1]),
    }));
    expect(windows).toEqual(expected);
    expect(windows.reduce((duration, window) => duration + window.expiresAt - window.startsAt, 0)).toBe(expiresAt - startsAt);
    for (let index = 0; index < windows.length; index++) {
      const window = windows[index];
      expect(window.start).toBeLessThanOrEqual(window.startsAt);
      expect(window.startsAt).toBeLessThan(window.expiresAt);
      expect(window.expiresAt).toBeLessThanOrEqual(window.end);
      expect(window.startsAt).toBeGreaterThanOrEqual(startsAt);
      expect(window.expiresAt).toBeLessThanOrEqual(expiresAt);
      if (index > 0) {
        expect(window.start).toBe(windows[index - 1].end);
        expect(window.startsAt).toBe(windows[index - 1].expiresAt);
      }
    }
  });

  test.each<RefreshCase>([
    { name: "UTC daily midnight", period: PERIODS[0], anchor: "2024-02-28T14:15:16.250Z", before: "2024-02-28T00:00:00.000Z", boundary: "2024-02-29T00:00:00.000Z", after: "2024-03-01T00:00:00.000Z" },
    { name: "subscription daily anniversary", period: PERIODS[1], anchor: "2024-02-28T14:15:16.250Z", before: "2024-02-28T14:15:16.250Z", boundary: "2024-02-29T14:15:16.250Z", after: "2024-03-01T14:15:16.250Z" },
    { name: "UTC month after leap day", period: PERIODS[2], anchor: "2024-01-31T14:15:16.250Z", before: "2024-02-01T00:00:00.000Z", boundary: "2024-03-01T00:00:00.000Z", after: "2024-04-01T00:00:00.000Z" },
    { name: "Jan31 monthly anniversary", period: PERIODS[3], anchor: "2026-01-31T14:15:16.250Z", before: "2026-01-31T14:15:16.250Z", boundary: "2026-02-28T14:15:16.250Z", after: "2026-03-31T14:15:16.250Z" },
    { name: "UTC yearly New Year", period: PERIODS[4], anchor: "2024-06-10T14:15:16.250Z", before: "2024-01-01T00:00:00.000Z", boundary: "2025-01-01T00:00:00.000Z", after: "2026-01-01T00:00:00.000Z" },
    { name: "Feb29 yearly anniversary", period: PERIODS[5], anchor: "2024-02-29T14:15:16.250Z", before: "2024-02-29T14:15:16.250Z", boundary: "2025-02-28T14:15:16.250Z", after: "2026-02-28T14:15:16.250Z" },
  ])("$name refreshes at the boundary, never one millisecond early", ({ anchor, period, before, boundary, after }) => {
    const refresh = instant(boundary);
    for (const delta of [-1, 0, 1]) {
      const startsAt = refresh + delta;
      expect(quotaWindows({ anchor: instant(anchor), startsAt, expiresAt: startsAt + 1, period }), `refresh offset ${delta}ms`).toEqual([{
        start: instant(delta < 0 ? before : boundary),
        end: instant(delta < 0 ? boundary : after),
        startsAt,
        expiresAt: startsAt + 1,
      }]);
    }
  });

  test.each([
    { name: "spring offset change", utc: ["2026-01-31T09:30:00.000Z", "2026-03-08T09:30:00.000Z", "2026-03-09T09:30:00.000Z"], offsets: ["2026-01-31T01:30:00.000-08:00", "2026-03-08T01:30:00.000-08:00", "2026-03-09T02:30:00.000-07:00"] },
    { name: "autumn first 01:30", utc: ["2026-01-31T08:30:00.000Z", "2026-11-01T08:30:00.000Z", "2026-11-02T08:30:00.000Z"], offsets: ["2026-01-31T00:30:00.000-08:00", "2026-11-01T01:30:00.000-07:00", "2026-11-02T00:30:00.000-08:00"] },
    { name: "autumn second 01:30", utc: ["2026-01-31T09:30:00.000Z", "2026-11-01T09:30:00.000Z", "2026-11-02T09:30:00.000Z"], offsets: ["2026-01-31T01:30:00.000-08:00", "2026-11-01T01:30:00.000-08:00", "2026-11-02T01:30:00.000-08:00"] },
  ].flatMap((scenario) => PERIODS.map((period) => ({ ...scenario, period }))))(
    "$name keeps absolute instants for $period.anchor/$period.interval",
    ({ utc, offsets, period }) => {
      const [anchor, startsAt, expiresAt] = utc.map(instant);
      const [offsetAnchor, offsetStart, offsetExpiry] = offsets.map(instant);
      expect([offsetAnchor, offsetStart, offsetExpiry]).toEqual([anchor, startsAt, expiresAt]);
      expect(quotaWindows({ anchor: offsetAnchor, startsAt: offsetStart, expiresAt: offsetExpiry, period })).toEqual(
        quotaWindows({ anchor, startsAt, expiresAt, period }),
      );
    },
  );

  test.each([
    { name: "empty grant", anchor: 0, startsAt: 1, expiresAt: 1 },
    { name: "inverted grant", anchor: 0, startsAt: 2, expiresAt: 1 },
    { name: "activation before its subscription anchor", anchor: 2, startsAt: 1, expiresAt: 3 },
  ].flatMap((scenario) => PERIODS.map((period) => ({ ...scenario, period }))))(
    "rejects $name for $period.anchor/$period.interval",
    ({ anchor, startsAt, expiresAt, period }) => {
      expect(() => quotaWindows({ anchor, startsAt, expiresAt, period })).toThrow("invalid_quota_window");
    },
  );
});

function instant(value: string): number {
  return Date.parse(value);
}

interface WindowCase {
  name: string;
  period: PeriodRule;
  anchor: string;
  boundaries: string[];
  active: string[];
}

interface RefreshCase {
  name: string;
  period: PeriodRule;
  anchor: string;
  before: string;
  boundary: string;
  after: string;
}
