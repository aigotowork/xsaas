/** @aiPurpose Show relative dates with an exact localized timestamp. */
"use client";

import { Tooltip } from "antd";
import { useLocale } from "@xsaas/i18n/client.ts";
import { formatDateTime } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";
import { ClientRelativeTime } from "@xsaas/saas-client/components/client-relative-time.tsx";

/** @aiPurpose Show relative and exact dates together. @aiUsage Pass a projected timestamp and an optional localized fallback for absent dates. */
export function RelativeDateCell({
  value,
  emptyLabel,
}: {
  value: Date | null | undefined;
  /** Rendered instead of a date when there is none, e.g. "Never". */
  emptyLabel?: string;
}) {
  const locale = useLocale();
  if (!value) {
    return emptyLabel ? <span className="text-muted-foreground">{emptyLabel}</span> : null;
  }

  return (
    <Tooltip title={formatDateTime(value, locale)}>
      <span>
        <ClientRelativeTime value={value} locale={locale} />
      </span>
    </Tooltip>
  );
}
