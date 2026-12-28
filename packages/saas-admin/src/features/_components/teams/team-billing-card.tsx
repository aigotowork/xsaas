"use client";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import { useAdminRead } from "@xsaas/saas-admin/runtime/use-admin-read.ts";

import { clientAdminTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Card, Space, Typography } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { CancelTeamSubscription } from "./cancel-team-subscription";

// Rendered only for a team that has a subscription to cancel. Its own Suspense boundary on the
// page, because the open-invoice total is a Stripe call.
//
// There is deliberately no ownership transfer control here. A banned or absent owner stays the
// owner on paper; a silent privilege grant is worse than a frozen team.
/** @aiPurpose Read the selected workspace billing risk through the financial browser capability. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function TeamBillingCard({ teamId }: { teamId: string }) {
  const t = useMessages(clientAdminTeamsMessages);
  const risk = useAdminRead({ key: ["team-billing-risk", teamId], read: (signal) => browserActionClient.getAdminTeamBillingRisk({ teamId }, { signal }) });

  if (!risk.stripeSubscriptionId) {
    return null
  }

  return (
    <Card title={t.billingTitle()}>
      <Space direction="vertical" size="middle" style={{ width: "100%" }}>
        <Typography.Paragraph>{t.billingDescription()}</Typography.Paragraph>
        <CancelTeamSubscription teamId={teamId} subscriptionStatus={risk.subscriptionStatus} memberCount={risk.memberCount} openInvoices={risk.openInvoices} />
      </Space>
    </Card>
  )
}
