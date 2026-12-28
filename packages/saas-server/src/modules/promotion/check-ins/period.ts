/** @aiPurpose Pure revision-independent check-in periods and fixed-zone calendar boundaries. */
import type { PromotionClaim, PromotionResult, PromotionRule } from "../contracts";

const MILLISECONDS_PER_SECOND = 1_000;
const CALENDAR_SEARCH_WINDOW_MS = 72 * 60 * 60 * MILLISECONDS_PER_SECOND;
const ROLLING_PERIOD_PREFIX = "rolling:";
const ROLLING_INITIAL_PERIOD = `${ROLLING_PERIOD_PREFIX}first`;

/** @aiPurpose Select the same period for preview and admission. @aiUsage Supply the latest accepted claim across all revisions; rolling waits start at its acceptance, regardless of reward fulfillment. */
export function selectCheckInPeriod({ checkIn, now, latestClaim }: {
  checkIn: NonNullable<PromotionRule["checkIn"]>;
  now: number;
  latestClaim: PromotionClaim | null;
}): PromotionResult<CheckInPeriod> {
  if (!Number.isSafeInteger(now) || now < 0 || !Number.isFinite(new Date(now + CALENDAR_SEARCH_WINDOW_MS).getTime())) {
    return { ok: false, error: { code: "invalid_input" } };
  }
  return checkIn.kind === "rolling" ? rollingPeriod({ checkIn, now, latestClaim }) : calendarPeriod({ checkIn, now, latestClaim });
}

function rollingPeriod({ checkIn, now, latestClaim }: {
  checkIn: Extract<NonNullable<PromotionRule["checkIn"]>, { kind: "rolling" }>;
  now: number; latestClaim: PromotionClaim | null;
}): PromotionResult<CheckInPeriod> {
  const intervalMs = checkIn.intervalSeconds * MILLISECONDS_PER_SECOND;
  const nextEligibleAt = latestClaim ? latestClaim.createdAt + intervalMs : null;
  if (!Number.isSafeInteger(checkIn.intervalSeconds) || checkIn.intervalSeconds <= 0 ||
      !Number.isSafeInteger(intervalMs) || (nextEligibleAt !== null && !Number.isSafeInteger(nextEligibleAt))) {
    return { ok: false, error: { code: "invalid_input" } };
  }
  if (latestClaim && nextEligibleAt !== null && now < nextEligibleAt) {
    if (!latestClaim.periodKey.startsWith(ROLLING_PERIOD_PREFIX)) {
      return { ok: false, error: { code: "invalid_input" } };
    }
    const previousClaimId = latestClaim.periodKey === ROLLING_INITIAL_PERIOD ? null : latestClaim.periodKey.slice(ROLLING_PERIOD_PREFIX.length);
    return { ok: true, value: { periodKey: latestClaim.periodKey, eligible: false, nextEligibleAt, currentClaimId: latestClaim.claimId, previousClaimId } };
  }
  return { ok: true, value: {
    periodKey: latestClaim ? `${ROLLING_PERIOD_PREFIX}${latestClaim.claimId}` : ROLLING_INITIAL_PERIOD,
    eligible: true, nextEligibleAt: null, currentClaimId: null, previousClaimId: latestClaim?.claimId ?? null,
  } };
}

function calendarPeriod({ checkIn, now, latestClaim }: {
  checkIn: Extract<NonNullable<PromotionRule["checkIn"]>, { kind: "calendar_day" }>;
  now: number; latestClaim: PromotionClaim | null;
}): PromotionResult<CheckInPeriod> {
  if (checkIn.timeZone.startsWith("+") || checkIn.timeZone.startsWith("-")) {
    return { ok: false, error: { code: "invalid_input" } };
  }
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: checkIn.timeZone, calendar: "iso8601", numberingSystem: "latn",
      year: "numeric", month: "2-digit", day: "2-digit",
    });
  } catch (error) {
    if (error instanceof RangeError) {
      return { ok: false, error: { code: "invalid_input" } };
    }
    throw error;
  }
  const periodKey = `day:${calendarDate({ formatter, now })}`;
  const currentClaim = latestClaim?.periodKey === periodKey ? latestClaim : null;
  return {
    ok: true,
    value: {
      periodKey, eligible: currentClaim === null, currentClaimId: currentClaim?.claimId ?? null,
      nextEligibleAt: currentClaim ? nextCalendarDay({ formatter, now }) : null,
    },
  };
}

function calendarDate({ formatter, now }: { formatter: Intl.DateTimeFormat; now: number }): string {
  const parts = formatter.formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  return `${year}-${month}-${day}`;
}

function nextCalendarDay({ formatter, now }: { formatter: Intl.DateTimeFormat; now: number }): number {
  const currentDate = calendarDate({ formatter, now });
  let lower = now;
  let upper = now + CALENDAR_SEARCH_WINDOW_MS;
  // Search instants instead of adding 24 hours: DST can shorten, extend, or skip local midnight.
  while (upper - lower > 1) {
    const midpoint = lower + Math.floor((upper - lower) / 2);
    if (calendarDate({ formatter, now: midpoint }) === currentDate) {
      lower = midpoint;
    } else {
      upper = midpoint;
    }
  }
  return upper;
}

/** @aiPurpose Temporal eligibility independent of campaign budgets and actor gates. @aiUsage currentClaimId identifies a waiting receipt; previousClaimId preserves the original rolling command, including replays. */
export interface CheckInPeriod {
  periodKey: string;
  eligible: boolean;
  nextEligibleAt: number | null;
  currentClaimId: string | null;
  previousClaimId?: string | null;
}
