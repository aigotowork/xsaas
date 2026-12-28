const MAX_CYCLES = 1200;
const DAY_MS = 86_400_000;

export function anchoredBoundary({ anchor, offset, interval }: {
  anchor: number;
  offset: number;
  interval: "month" | "year";
}): number {
  const origin = new Date(anchor);
  const months = interval === "year" ? offset * 12 : offset;
  const first = new Date(Date.UTC(origin.getUTCFullYear(), origin.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(origin.getUTCDate(), lastDay),
    origin.getUTCHours(), origin.getUTCMinutes(), origin.getUTCSeconds(), origin.getUTCMilliseconds());
}

export function quotaWindows({ anchor, startsAt, expiresAt, period }: {
  anchor: number;
  startsAt: number;
  expiresAt: number;
  period: { interval: "day" | "month" | "year"; anchor: "calendar_utc" | "subscription_start" };
}): Array<{ start: number; end: number; startsAt: number; expiresAt: number }> {
  if (expiresAt <= startsAt || anchor > startsAt) {
    throw new Error("invalid_quota_window");
  }
  const windows = [];
  let { start, offset } = firstQuotaWindow({ anchor, startsAt, period });
  if (start > startsAt) {
    offset--;
    start = period.interval === "day" ? anchor + offset * DAY_MS : anchoredBoundary({ anchor, offset, interval: period.interval });
  }
  for (let count = 0; start < expiresAt && count < MAX_CYCLES; count++) {
    const end = nextQuotaBoundary({ anchor, start, offset, period });
    // Quota identity is the full canonical window; its cap applies only while this grant is active.
    windows.push({ start, end, startsAt: Math.max(start, startsAt), expiresAt: Math.min(end, expiresAt) });
    start = end;
    offset++;
  }
  if (start < expiresAt) {
    throw new Error("quota_window_limit");
  }
  return windows;
}

function firstQuotaWindow({ anchor, startsAt, period }: { anchor: number; startsAt: number; period: QuotaPeriod }) {
  const date = new Date(startsAt);
  const origin = new Date(anchor);
  const offset = period.interval === "day" ? Math.floor((startsAt - anchor) / DAY_MS)
    : Math.floor(((date.getUTCFullYear() - origin.getUTCFullYear()) * 12 + date.getUTCMonth() - origin.getUTCMonth()) / (period.interval === "year" ? 12 : 1));
  const start = period.anchor === "calendar_utc"
    ? Date.UTC(date.getUTCFullYear(), period.interval === "year" ? 0 : date.getUTCMonth(), period.interval === "day" ? date.getUTCDate() : 1)
    : period.interval === "day" ? anchor + offset * DAY_MS : anchoredBoundary({ anchor, offset, interval: period.interval });
  return { start, offset };
}

function nextQuotaBoundary({ anchor, start, offset, period }: { anchor: number; start: number; offset: number; period: QuotaPeriod }) {
  if (period.anchor === "subscription_start") {
    return period.interval === "day" ? anchor + (offset + 1) * DAY_MS : anchoredBoundary({ anchor, offset: offset + 1, interval: period.interval });
  }
  if (period.interval === "day") {
    return start + DAY_MS;
  }
  const date = new Date(start);
  return Date.UTC(date.getUTCFullYear() + (period.interval === "year" ? 1 : 0), period.interval === "year" ? 0 : date.getUTCMonth() + 1, 1);
}

export function coveredCycles({ anchor, coverageStart, coverageEnd, interval }: {
  anchor: number;
  coverageStart: number;
  coverageEnd: number;
  interval: "month" | "year";
}): Array<{ start: number; end: number }> {
  if (![anchor, coverageStart, coverageEnd].every(Number.isSafeInteger) || coverageEnd <= coverageStart || anchor > coverageStart) {
    throw new Error("invalid_coverage");
  }
  const startDate = new Date(coverageStart);
  const anchorDate = new Date(anchor);
  const months = (startDate.getUTCFullYear() - anchorDate.getUTCFullYear()) * 12 + startDate.getUTCMonth() - anchorDate.getUTCMonth();
  const firstOffset = Math.max(0, Math.floor(months / (interval === "year" ? 12 : 1)) - 1);
  const cycles = [];
  for (let offset = firstOffset; offset < firstOffset + MAX_CYCLES; offset++) {
    const start = anchoredBoundary({ anchor, offset, interval });
    if (start >= coverageEnd) {
      return cycles;
    }
    const end = anchoredBoundary({ anchor, offset: offset + 1, interval });
    // Partial prorated lines do not authorize a full recurring credit grant.
    if (start >= coverageStart && end <= coverageEnd) {
      cycles.push({ start, end });
    }
  }
  throw new Error("coverage_too_long");
}

interface QuotaPeriod {
  interval: "day" | "month" | "year";
  anchor: "calendar_utc" | "subscription_start";
}
