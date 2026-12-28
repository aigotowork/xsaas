"use client";

import { clientAdminBillingWorkbenchConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Retain bounded filter windows and honest cursor navigation across workbench pages. */

import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { workbenchHref, type WorkbenchSearchParams } from "@xsaas/saas-server/modules/administration/billing/console/workbench-query.ts";
import type { BillingQueryInput } from "@xsaas/saas-server/modules/billing/queries/contracts.ts";

/** @aiPurpose Preserve the evaluated window in paging links. @aiUsage Call after parsing a workbench query. */
export function workbenchWindowSearch({
  query,
  input,
}: {
  query: WorkbenchSearchParams;
  input: BillingQueryInput;
}): WorkbenchSearchParams {
  return {
    ...query,
    scope: query.scope ?? "platform",
    from: input.time ? new Date(input.time.from).toISOString() : undefined,
    until: input.time ? new Date(input.time.until).toISOString() : undefined,
  };
}

/** @aiPurpose Navigate a keyset page without inventing totals or offsets. @aiUsage Any workbench collection. */
export function WorkbenchPaging({
  path,
  query,
  nextCursor,
}: {
  path: string;
  query: WorkbenchSearchParams;
  nextCursor: string | null;
}) {
  const t = useMessages(clientAdminBillingWorkbenchConsoleMessages);
  return (
    <nav
      className="flex flex-wrap items-center gap-4"
      aria-label={t.paging()}
    >
      {query.cursor && (
        <Link
          href={workbenchHref({ path, query, changes: { cursor: undefined } })}
        >
          {t.first()}
        </Link>
      )}
      {nextCursor && (
        <Link
          href={workbenchHref({ path, query, changes: { cursor: nextCursor } })}
        >
          {t.next()}
        </Link>
      )}
    </nav>
  );
}
