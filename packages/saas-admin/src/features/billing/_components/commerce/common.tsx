/** @aiPurpose Present commerce identity, query coverage and independent cursor navigation. */
"use client";
import { clientAdminBillingCommerceConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Collapse, Space, Tag, Typography } from "antd";
import { AdminHelpPopover } from "../../../_components/console/admin-help-popover";
import "../billing-console.css";
import type { ReactNode } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { BillingQueryPage } from "@xsaas/saas-server/modules/billing/queries/contracts.ts";
import { commerceDate, commerceHref } from "@xsaas/saas-server/modules/administration/billing/console/commerce-presentation.ts";

/** @aiPurpose Display stored-fact coverage without claiming a complete provider mirror. @aiUsage Every commerce collection and independently paged detail section. */
export function CoverageNotice({ page, children }: { page: Pick<BillingQueryPage<unknown>, "coverage" | "evaluatedAt">; children?: ReactNode }) {
  const t = useMessages(clientAdminBillingCommerceConsoleMessages);
  return <AdminHelpPopover title={t.queryDetails()}>
    <Typography.Paragraph>{t.observed({ at: commerceDate(page.evaluatedAt) })}</Typography.Paragraph>
    {children}
    {!page.coverage.complete && <><Typography.Text strong>{t.incomplete()}</Typography.Text><ul>{page.coverage.limitations.map((code) => <li key={code}>{t.limitation({ code })}</li>)}</ul></>}
  </AdminHelpPopover>;
}

/** @aiPurpose Expose original evidence separately from readable business facts. @aiUsage Collapsed immutable snapshots and staff-only records. */
export function JsonEvidence({ value }: { value: unknown }) {
  const t = useMessages(clientAdminBillingCommerceConsoleMessages);
  return <Collapse size="small" ghost items={[{ key: "json", label: t.json(), children: <pre className="billing-evidence" tabIndex={0}>{JSON.stringify(value, null, 2)}</pre> }]} />;
}

/** @aiPurpose Move one bounded collection cursor without altering another section's cursor. @aiUsage Native nextCursor only; no offset or invented total. */
export function CursorNavigation({ pathname, query, nextCursor, cursorKey = "cursor", count, label }: {
  pathname: string; query: Record<string, string>; nextCursor: string | null; cursorKey?: string; count: number; label?: string;
}) {
  const t = useMessages(clientAdminBillingCommerceConsoleMessages);
  return <nav aria-label={label ?? t.paging()}><Space wrap>
    <Typography.Text>{t.pageCount( { count })}</Typography.Text>
    {query[cursorKey] && <Link href={commerceHref({ pathname, query, changes: { [cursorKey]: undefined } })}>{t.firstPage()}</Link>}
    {nextCursor && <Link href={commerceHref({ pathname, query, changes: { [cursorKey]: nextCursor } })}>{t.nextPage()}</Link>}
  </Space></nav>;
}

/** @aiPurpose Keep beneficiary identity separate from the checkout actor. @aiUsage Purchase, subscription and fulfillment targets. */
export function TargetLink({ target, name }: { target: BillingTarget; name?: string | null }) {
  const query = target.resource ? new URLSearchParams({ resourceKind: target.resource.kind, resourceId: target.resource.id }).toString() : "";
  return <div className="flex flex-col gap-1"><Link href={`/admin/billing/workspaces/${encodeURIComponent(target.workspaceId)}${query ? `?${query}` : ""}`}>{name ?? target.workspaceId}</Link>
    {target.resource && <Typography.Text code>{target.resource.kind} / {target.resource.id}</Typography.Text>}
  </div>;
}

/** @aiPurpose Translate execution/payment status while retaining the native machine value. @aiUsage All commerce status dimensions. */
export function CommerceStatus({ value }: { value: string | null }) {
  const t = useMessages(clientAdminBillingCommerceConsoleMessages);
  return <Tag>{t.state( { value: value ?? "unknown" })}</Tag>;
}

/** @aiPurpose Distinguish invalid filters from failed reads and actual empty results. @aiUsage RSC read failure projection. */
export function CommerceReadError({ kind }: { kind: "input" | "read" }) {
  const t = useMessages(clientAdminBillingCommerceConsoleMessages);
  return <Alert type="error" showIcon message={t.format(kind === "input" ? "invalidFilters" : "readFailed")} />;
}
