/** @aiPurpose Check fixed-zone calendar transitions and acceptance-anchored rolling periods. */
import { describe, expect, it } from "vitest";

import type { PromotionClaim } from "../contracts";
import { selectCheckInPeriod } from "./period";

describe("calendar check-in periods", () => {
  it("uses the campaign timezone instead of UTC or a profile timezone", () => {
    const now = Date.parse("2026-11-01T16:00:00.000Z");
    const result = selectCheckInPeriod({ checkIn: { kind: "calendar_day", timeZone: "Asia/Shanghai" }, now, latestClaim: null });
    expect(result).toEqual({ ok: true, value: { periodKey: "day:2026-11-02", eligible: true, nextEligibleAt: null, currentClaimId: null } });
  });

  it.each([
    { timeZone: "America/New_York", start: "2026-03-08T05:00:00Z", end: "2026-03-09T04:00:00Z", date: "2026-03-08", hours: 23 },
    { timeZone: "America/New_York", start: "2026-11-01T04:00:00Z", end: "2026-11-02T05:00:00Z", date: "2026-11-01", hours: 25 },
    { timeZone: "Australia/Lord_Howe", start: "2026-10-03T13:30:00Z", end: "2026-10-04T13:00:00Z", date: "2026-10-04", hours: 23.5 },
    { timeZone: "America/Sao_Paulo", start: "2018-11-03T03:00:00Z", end: "2018-11-04T03:00:00Z", date: "2018-11-03", hours: 24 },
  ])("resets at the real next local date: $timeZone $date", ({ timeZone, start, end, date, hours }) => {
    const now = Date.parse(start);
    const latestClaim = makeClaim({ now, periodKey: `day:${date}` });
    const checkIn = { kind: "calendar_day" as const, timeZone };
    const selected = selectCheckInPeriod({ checkIn, now, latestClaim });
    expect(selected).toEqual({ ok: true, value: {
      periodKey: latestClaim.periodKey, eligible: false, currentClaimId: latestClaim.claimId, nextEligibleAt: Date.parse(end),
    } });
    expect(Date.parse(end) - now).toBe(hours * 60 * 60 * 1_000);
    expect(selectCheckInPeriod({ checkIn, now: Date.parse(end) - 1, latestClaim })).toMatchObject({ ok: true, value: { eligible: false } });
    expect(selectCheckInPeriod({ checkIn, now: Date.parse(end), latestClaim })).toMatchObject({ ok: true, value: { eligible: true, currentClaimId: null } });
  });

  it("does not reopen the repeated hour at the end of DST", () => {
    const latestClaim = makeClaim({ now: Date.parse("2026-11-01T05:30:00Z"), periodKey: "day:2026-11-01" });
    const result = selectCheckInPeriod({ checkIn: { kind: "calendar_day", timeZone: "America/New_York" }, now: Date.parse("2026-11-01T06:30:00Z"), latestClaim });
    expect(result).toMatchObject({ ok: true, value: { eligible: false, periodKey: latestClaim.periodKey, nextEligibleAt: Date.parse("2026-11-02T05:00:00Z") } });
  });

  it.each(["not/a-zone", "+08:00", "-05:00"])("requires an IANA timezone instead of %s", (timeZone) => {
    expect(selectCheckInPeriod({ checkIn: { kind: "calendar_day", timeZone }, now: 1_000, latestClaim: null })).toEqual({ ok: false, error: { code: "invalid_input" } });
  });
});

describe("rolling check-in periods", () => {
  const checkIn = { kind: "rolling" as const, intervalSeconds: 24 * 60 * 60 };

  it("uses one initial period even when the first attempt crosses a time bucket", () => {
    const early = selectCheckInPeriod({ checkIn, now: 1_000, latestClaim: null });
    const late = selectCheckInPeriod({ checkIn, now: 25 * 60 * 60 * 1_000, latestClaim: null });
    expect(early).toEqual(late);
    expect(early).toMatchObject({ ok: true, value: { periodKey: "rolling:first", eligible: true } });
  });

  it("waits from acceptance and advances exactly at the interval boundary", () => {
    const accepted = Date.parse("2026-11-01T10:37:00Z");
    const latestClaim = makeClaim({ now: accepted, periodKey: "rolling:first" });
    const due = accepted + checkIn.intervalSeconds * 1_000;
    expect(selectCheckInPeriod({ checkIn, now: due - 1, latestClaim })).toEqual({ ok: true, value: {
      eligible: false, periodKey: latestClaim.periodKey, nextEligibleAt: due, currentClaimId: latestClaim.claimId, previousClaimId: null,
    } });
    expect(selectCheckInPeriod({ checkIn, now: due, latestClaim })).toEqual({ ok: true, value: {
      eligible: true, periodKey: `rolling:${latestClaim.claimId}`, nextEligibleAt: null, currentClaimId: null, previousClaimId: latestClaim.claimId,
    } });
  });

  it("keeps the next identity stable across missed intervals and campaign revisions", () => {
    const latestClaim = makeClaim({ now: 1_000, periodKey: "rolling:first" });
    const first = selectCheckInPeriod({ checkIn, now: 90_000_000, latestClaim });
    const later = selectCheckInPeriod({ checkIn, now: 900_000_000, latestClaim: { ...latestClaim, campaignRevision: 17 } });
    expect(first).toEqual(later);
  });

  it.each([0, -1, 0.5, Number.NaN, Number.MAX_SAFE_INTEGER])("refuses invalid interval %s", (intervalSeconds) => {
    expect(selectCheckInPeriod({ checkIn: { kind: "rolling", intervalSeconds }, now: 1_000, latestClaim: null })).toEqual({ ok: false, error: { code: "invalid_input" } });
  });

  it.each([-1, 1.1, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER])("refuses an invalid instant %s", (now) => {
    expect(selectCheckInPeriod({ checkIn, now, latestClaim: null })).toEqual({ ok: false, error: { code: "invalid_input" } });
  });
});

function makeClaim({ now, periodKey }: { now: number; periodKey: string }): PromotionClaim {
  return {
    claimId: "accepted-claim", campaignId: "campaign", campaignRevision: 1, ruleKey: "check-in", actorUserId: "user",
    target: { userId: "user", workspaceId: "personal" }, source: { kind: "check_in", sourceId: "accepted-source" },
    requestKey: "accepted-request", periodKey, createdAt: now,
  };
}
