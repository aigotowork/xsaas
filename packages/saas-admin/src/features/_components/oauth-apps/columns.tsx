/** @aiPurpose Define OAuth identity columns without conflating registration source and verification. */
"use client";
import { clientAdminOAuthAppsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Button, Dropdown, Space, Tag, Typography } from "antd";
import type { TableColumnsType } from "antd";
import { MoreActionsIcon as MoreHorizontal } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import type { OAuthAppRegistrationSource } from "@xsaas/app/db/schema.ts";
import { useAdminCopy } from "@xsaas/saas-admin/features/_components/console/use-admin-copy.ts";
import { formatDateTime } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";
import type { getOAuthAppsAction } from "@xsaas/app/generated/browser/administration.ts";
import { AdminHelpPopover } from "../console/admin-help-popover";

const SOURCE_LABEL_KEY = { cimd: "sourceCimd", dcr: "sourceDcr", portal: "sourcePortal" } as const satisfies Record<OAuthAppRegistrationSource, string>;

export type OAuthAppRow = NonNullable<Awaited<ReturnType<typeof getOAuthAppsAction>>["data"]>["apps"][number];

/** @aiPurpose Build columns for the paginated registry. @aiUsage Route mutations back to the table’s confirmation owner. */
export function createOAuthAppColumns({ handlers, labels }: {
  handlers: OAuthAppActionHandlers;
  labels: Record<"name" | "clientId" | "source" | "verified" | "created" | "lastRenewed" | "actions", string>;
}): TableColumnsType<OAuthAppRow> {
  return [
    { title: labels.name, dataIndex: "name", render: (_, row) => <NameCell row={row} /> },
    { title: labels.clientId, dataIndex: "clientId", render: (value: string) => <Typography.Text code copyable className="break-all">{value}</Typography.Text> },
    { title: labels.source, dataIndex: "registrationSource", render: (_, row) => <SourceCell row={row} /> },
    { title: <VerificationHeading label={labels.verified} />, dataIndex: "verifiedAt", render: (_, row) => <VerifiedCell row={row} /> },
    { title: labels.created, dataIndex: "createdAt", render: (value: Date | null) => <DateCell value={value} /> },
    { title: labels.lastRenewed, dataIndex: "lastRenewedAt", render: (_, row) => <RenewalCell row={row} /> },
    { title: labels.actions, key: "actions", render: (_, row) => <ActionsCell row={row} handlers={handlers} /> },
  ];
}

function NameCell({ row }: { row: OAuthAppRow }) {
  const t = useMessages(clientAdminOAuthAppsMessages);
  return <div className="flex items-center gap-2">
    {row.logoUri ? (
      // Self-asserted third-party asset: never routed through the image optimizer.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={row.logoUri} alt="" className="size-6 rounded object-contain" referrerPolicy="no-referrer" />
    ) : null}
    <span>{row.name ?? t.unnamed()}</span>
  </div>;
}

function DateCell({ value }: { value: Date | null }) {
  const t = useMessages(clientAdminOAuthAppsMessages);
  const locale = useLocale();
  return <span>{value ? formatDateTime(value, locale) : t.never()}</span>;
}

function VerifiedCell({ row }: { row: OAuthAppRow }) {
  const t = useMessages(clientAdminOAuthAppsMessages);
  return <Tag color={row.verifiedAt ? "success" : "default"}>{t.format(row.verifiedAt ? "verified" : "unverified")}</Tag>;
}

function VerificationHeading({ label }: { label: string }) {
  const t = useMessages(clientAdminOAuthAppsMessages);
  return <Space>{label}<AdminHelpPopover title={label}><Typography.Paragraph>{t.verificationMeaning()}</Typography.Paragraph><Typography.Paragraph>{t.description()}</Typography.Paragraph></AdminHelpPopover></Space>;
}

function SourceCell({ row }: { row: OAuthAppRow }) {
  const t = useMessages(clientAdminOAuthAppsMessages);
  return <Tag>{t.format(row.registrationSource ? SOURCE_LABEL_KEY[row.registrationSource] : "sourceUnknown")}</Tag>;
}

function RenewalCell({ row }: { row: OAuthAppRow }) {
  const t = useMessages(clientAdminOAuthAppsMessages);
  return row.registrationSource === "dcr" ? <DateCell value={row.lastRenewedAt} /> : <span>{t.notApplicable()}</span>;
}

function ActionsCell({ row, handlers }: { row: OAuthAppRow; handlers: OAuthAppActionHandlers }) {
  const t = useMessages(clientAdminOAuthAppsMessages);
  const { copy } = useAdminCopy();
  return <Dropdown trigger={["click"]} menu={{ items: [
    { key: "copy", label: t.copyClientId(), onClick: () => { void copy({ value: row.clientId }); } },
    { key: "verify", label: t.format(row.verifiedAt ? "unverifyAction" : "verifyAction"), disabled: handlers.disabled, onClick: () => handlers.onToggleVerified(row) },
    { key: "delete", label: t.deleteAction(), danger: true, disabled: handlers.disabled, onClick: () => handlers.onDelete(row) },
  ] }}><Button aria-label={t.openMenu()} icon={<MoreHorizontal className="size-4" />} /></Dropdown>;
}

interface OAuthAppActionHandlers {
  onToggleVerified: (row: OAuthAppRow) => void;
  onDelete: (row: OAuthAppRow) => void;
  disabled?: boolean;
}
