import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminTeamsMessages, clientAdminUsersMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { notFound } from "@xsaas/saas-admin/runtime/errors.ts";
import { Suspense } from "react";

import { Alert, Card, Skeleton, Space, Tag } from "antd";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { teamReturnHref } from "../navigation";
import { RenameTeam } from "../../_components/teams/rename-team";
import { TeamOverviewCards } from "../../_components/teams/team-overview-cards";
import { TeamBillingCard } from "../../_components/teams/team-billing-card";
import { TeamSections } from "../../_components/teams/team-sections";

/** @aiPurpose Load a workspace header and retain independent management panels. @aiUsage The Admin data router supplies team identity and list context. */
export async function loadScreen({ params, searchParams, locale: contextLocale, signal }: AdminScreenInput) {
  const { teamId } = params;

  const [team, t, tUsers] = await Promise.all([
    browserActionClient.getAdminTeamHeader({ teamId }, { signal }),
    getMessages({ locale: contextLocale, module: clientAdminTeamsMessages }),
    getMessages({ locale: contextLocale, module: clientAdminUsersMessages }),
  ])
  if (!team) {
    notFound()
  }

  const returnTo = teamReturnHref(searchParams.returnTo);
  return (
    <AdminPage
      variant="detail"
      title={team.name}
      description={t.teamId( { id: team.id })}
      breadcrumbs={[
        { href: "/admin", title: t.breadcrumbAdmin() },
        { href: returnTo, title: t.breadcrumbTeams() },
        { title: team.name },
      ]}
      extra={<Space wrap>
        <Tag color={team.kind === "personal" ? "blue" : "default"}>{t.format(team.kind === "personal" ? "kindPersonal" : "kindShared")}</Tag>
        <Tag>{team.planId}</Tag>
        <Tag>{team.subscriptionStatus ? tUsers.subscriptionStatus( { status: team.subscriptionStatus }) : t.noSubscriptionBadge()}</Tag>
        <Link href={returnTo}>{t.backToList()}</Link>
        <RenameTeam teamId={team.id} currentName={team.name} />
      </Space>}
    >
      <Space direction="vertical" size="large" className="w-full">
        {team.kind === "personal" ? <Alert type="info" showIcon message={t.kindPersonal()} description={t.personalConstraints()} /> : null}
        <TeamOverviewCards team={team} />
        {team.stripeSubscriptionId ? <Suspense fallback={<Card><Skeleton active /></Card>}>
          <TeamBillingCard teamId={team.id} />
        </Suspense> : null}
        <Suspense fallback={<Card><Skeleton active /></Card>}>
          <TeamSections teamId={team.id} teamName={team.name} memberCount={team.memberCount} kind={team.kind} />
        </Suspense>
      </Space>
    </AdminPage>
  )
}
