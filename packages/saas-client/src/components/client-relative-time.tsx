"use client";

import { useIsClient } from "usehooks-ts";

import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { formatDateTime, formatRelativeDateTime } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";

/**
 * The server and the browser read "now" at different times, so a relative time can differ
 * across a minute boundary and break hydration. Render the fixed absolute time until mount.
 */
/** @aiPurpose Render a stable timestamp that becomes relative in the browser.
 * @aiUsage Supply the canonical timestamp and locale; initial rendering stays deterministic. */
export function ClientRelativeTime({
  value,
  locale,
}: {
  value: Date | string | number;
  locale: Locale;
}) {
  const isClient = useIsClient();
  const date = new Date(value);

  return (
    <time dateTime={date.toISOString()}>
      {isClient ? formatRelativeDateTime(date, locale) : formatDateTime(date, locale)}
    </time>
  );
}
