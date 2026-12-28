"use client";

import { clientAdminTeamsMessages, clientAdminUsersMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Card, Descriptions, Space } from "antd";
import { ADMIN_USERS_PATH } from "@xsaas/app/config/constants.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { AdminTeamHeader } from "@xsaas/saas-server/modules/administration/teams/index.ts";
import { formatDateTime } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";

/** @aiPurpose Render team overview cards within its owning administration task. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function TeamOverviewCards({ team }: { team: AdminTeamHeader }) {
  const t = useMessages(clientAdminTeamsMessages);
  const locale = useLocale();
  const tUsers = useMessages(clientAdminUsersMessages);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title={t.detailsTitle()}>
        <Descriptions column={1} items={[
          { key: "kind", label: t.columnKind(), children: t.format(team.kind === "personal" ? "kindPersonal" : "kindShared") },
          { key: "owners", label: t.columnOwner(), children: <Space direction="vertical" size={0}>{team.owners.length ? team.owners.map((owner) => <Link key={owner.userId} href={`${ADMIN_USERS_PATH}/${owner.userId}`}>{owner.email || owner.name || owner.userId}</Link>) : t.none()}</Space> },
          { key: "slug", label: t.fieldSlug(), children: team.slug },
          { key: "description", label: t.fieldDescription(), children: team.description || t.notProvided() },
          { key: "createdAt", label: t.columnCreated(), children: formatDateTime(team.createdAt, locale) },
          { key: "members", label: t.columnMembers(), children: team.memberCount },
        ]} />
      </Card>
      <Card title={t.billingTitle()}>
        <Descriptions column={1} items={[
          { key: "plan", label: t.columnPlan(), children: team.planId },
          { key: "status", label: t.columnStatus(), children: team.subscriptionStatus ? tUsers.subscriptionStatus( { status: team.subscriptionStatus }) : t.noSubscription() },
          { key: "email", label: t.fieldBillingEmail(), children: team.billingEmail || t.notSet() },
          { key: "customer", label: t.fieldStripeCustomer(), children: team.stripeCustomerId || t.none() },
          { key: "subscription", label: t.fieldStripeSubscription(), children: team.stripeSubscriptionId || t.none() },
          { key: "ledger", label: t.workspaceBilling(), children: <Link href={`/admin/billing/workspaces/${team.id}`}>{t.openBilling()}</Link> },
        ]} />
      </Card>
    </div>
  );
}
