"use client"
import { clientAdminTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Button, Space, Typography } from "antd";
import { useAdminCopy } from "@xsaas/saas-admin/features/_components/console/use-admin-copy.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { toCsv } from "@xsaas/saas-server/runtime/utils/csv.ts";
import type { Team } from "./columns";

/** Column order of the CSV a bulk copy produces, so a paste into a sheet lands with column names. */
const CSV_HEADER = ["id", "name", "slug", "members", "plan", "subscriptionStatus"]

/** @aiPurpose Render teams bulk actions within its owning administration task. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function toTeamsCsv(teams: Team[]): string {
  return toCsv({
    header: CSV_HEADER,
    rows: teams.map((team) => [
      team.id,
      team.name,
      team.slug,
      team.memberCount,
      team.planId,
      team.subscriptionStatus,
    ]),
  })
}

// Deliberately read-only. Bulk deletion of teams would cascade through memberships, invitations,
// roles, API keys, and a live Stripe subscription, so it is a per-team decision, not a checkbox.
/** @aiPurpose Render teams bulk actions within its owning administration task. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function TeamsBulkActions({
  teams,
  onClear,
}: {
  teams: Team[]
  onClear: () => void
}) {
  const t = useMessages(clientAdminTeamsMessages)
  const { copy } = useAdminCopy()

  return (
    <Space wrap>
      <Typography.Text>{t.selectedOnPage( { count: teams.length })}</Typography.Text>
      <Button onClick={() => void copy({ value: teams.map((team) => team.id).join("\n"), successMessage: t.toastIdsCopied() })}>{t.copyIds()}</Button>
      <Button onClick={() => void copy({ value: teams.map((team) => team.slug).join("\n"), successMessage: t.toastSlugsCopied() })}>{t.copySlugs()}</Button>
      <Button onClick={() => void copy({ value: toTeamsCsv(teams), successMessage: t.toastCsvCopied() })}>{t.copyCsv()}</Button>
      <Button type="text" onClick={onClear}>{t.clear()}</Button>
    </Space>
  )
}
