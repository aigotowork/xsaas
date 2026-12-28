"use client";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import { useAdminRead } from "@xsaas/saas-admin/runtime/use-admin-read.ts";

import { clientAdminUsersMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Stream account access impact and immutable decision history into user details. */

import { Alert, Card, Flex, Tag } from "antd";

import { ADMIN_TEAMS_PATH, ADMIN_USERS_PATH } from "@xsaas/app/config/constants.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import type { TeamBillingRisk } from "@xsaas/saas-server/modules/administration/team-billing-admin/index.ts";
import type { UserBanImpact, UserBanEvent } from "@xsaas/saas-server/modules/account/administration/index.ts";
import { formatDateTime } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";
import { formatPrice } from "@xsaas/saas-server/runtime/utils/formatting/format-price.ts";
import { UserAccessActions } from "./user-access-actions";

/** @aiPurpose Present the original ban impact and history without blocking the user overview. @aiUsage Render behind the user page's local Suspense after its admin guard. */
export function UserBanSection({ userId }: { userId: string }) {
  const { impact, events } = useAdminRead({ key: ["user-ban-state", userId], read: (signal) => browserActionClient.getAdminUserBanState({ userId }, { signal }) });
  const t = useMessages(clientAdminUsersMessages);
  const locale = useLocale();
  const latestBan = events.find((event) => event.action === "ban");
  // A retained subscription id can indicate an unfinished cancellation; it does not prove a retry was queued.
  const cancellationPending = impact.isBanned ? impact.ownedTeams.filter((team) => team.stripeSubscriptionId) : [];

  return (
    <Card title={t.suspensionTitle()}>
      <Flex vertical gap="middle">
        <p>{t.suspensionDescription()}</p>
        <div><Tag color={impact.isBanned ? "error" : "success"}>{impact.isBanned ? t.banned() : t.accessAllowed()}</Tag></div>
        {impact.isBanned ? <p>{latestBan ? t.bannedOn( { date: formatDateTime(latestBan.createdAt, locale) }) : t.bannedWithoutDate()}</p> : null}
        {cancellationPending.length > 0 ? (
          <Alert type="warning" showIcon message={t.accessCancellationPending( { teams: cancellationPending.map((team) => team.teamName).join(", ") })} />
        ) : null}
        {impact.isAdmin ? (
          <Alert type="info" showIcon message={t.adminBanGuard.rich( { role: (chunks) => <code>{chunks}</code> })} />
        ) : (
          <UserAccessActions key={userId} userId={userId} email={impact.email} isBanned={impact.isBanned}
            cancelledSubscriptionCount={latestBan?.cancelledSubscriptionCount ?? 0}
            impactSummary={<BanImpactSummary impact={impact} />} />
        )}
        <Card type="inner" title={t.historyTitle()}>
          <BanHistory events={events} />
        </Card>
      </Flex>
    </Card>
  );
}

function BanImpactSummary({ impact }: { impact: UserBanImpact }) {
  const t = useMessages(clientAdminUsersMessages);
  return (
    <Alert type="warning" showIcon message={t.impactWarning()} description={
      <Flex vertical gap="small">
        <p>{t.impactCredentials( { keys: impact.apiKeyCount, apps: impact.connectedAppCount })}{" "}
          {impact.pendingInvitationCount > 0 ? t.impactInvitations( { count: impact.pendingInvitationCount }) : t.impactNoInvitations()}</p>
        {impact.ownedTeams.length > 0 ? (
          <div>
            <p className="font-medium">{t.ownedTeams()}</p>
            <ul className="m-0 list-none space-y-2 p-0">{impact.ownedTeams.map((team) => <OwnedTeamRow key={team.teamId} team={team} />)}</ul>
          </div>
        ) : <p>{t.noOwnedTeams()}</p>}
        {impact.memberOnlyTeams.length > 0 ? (
          <div>
            <p className="font-medium">{t.memberTeams()}</p>
            <ul className="m-0 list-disc pl-5">{impact.memberOnlyTeams.map((team) => (
              <li key={team.teamId}><Link href={`${ADMIN_TEAMS_PATH}/${team.teamId}`} className="underline">{team.teamName}</Link></li>
            ))}</ul>
          </div>
        ) : null}
        <p>{t.accessCustomerRetained()}</p>
      </Flex>
    } />
  );
}

function OwnedTeamRow({ team }: { team: TeamBillingRisk }) {
  const t = useMessages(clientAdminUsersMessages);
  const locale = useLocale();
  const otherMembers = Math.max(team.memberCount - 1, 0);
  return (
    <li>
      <Card size="small">
        <Flex wrap gap="small" align="center">
          <Link href={`${ADMIN_TEAMS_PATH}/${team.teamId}`} className="font-medium underline">{team.teamName}</Link>
          <Tag>{team.plan.name}</Tag>
          {team.interval ? <Tag>{t.billingInterval( { interval: team.interval })}</Tag> : null}
          {team.subscriptionStatus ? <Tag>{t.subscriptionStatus( { status: team.subscriptionStatus })}</Tag> : null}
        </Flex>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>{team.stripeSubscriptionId ? t.cancelImmediately() : t.noSubscription()}</li>
          {otherMembers > 0 ? <li className="font-medium">{t.otherMembersLosePlan( { count: otherMembers })}</li> : null}
          {team.openInvoices.count > 0 && team.openInvoices.currency ? <li>{t.unpaidInvoices( {
            amount: formatPrice({ amount: team.openInvoices.totalAmount, currency: team.openInvoices.currency, locale }),
            count: team.openInvoices.count,
          })}</li> : null}
        </ul>
      </Card>
    </li>
  );
}

function BanHistory({ events }: { events: UserBanEvent[] }) {
  const t = useMessages(clientAdminUsersMessages);
  const locale = useLocale();
  if (events.length === 0) {
    return <p>{t.historyEmpty()}</p>;
  }
  return (
    <ul className="m-0 list-none space-y-3 p-0">
      {events.map((event) => (
        <li key={event.id}>
          <Card size="small">
            <Flex wrap gap="small" align="center">
              <Tag color={event.action === "ban" ? "error" : "success"}>{event.action === "ban" ? t.banned() : t.unbanned()}</Tag>
              <span>{formatDateTime(event.createdAt, locale)}</span>
              {event.actorUserId ? <span>{t.historyActor.rich( {
                actor: event.actorName ?? event.actorUserId,
                person: (chunks) => <Link href={`${ADMIN_USERS_PATH}/${event.actorUserId}`} title={event.actorUserId ?? undefined}
                  className={event.actorName ? "underline" : "font-mono underline"}>{chunks}</Link>,
              })}</span> : null}
            </Flex>
            <p className="mt-2 whitespace-pre-wrap"><strong>{t.historyInternalReason()}</strong> {event.internalReason}</p>
            {event.externalReason ? <p className="whitespace-pre-wrap"><strong>{t.historyExternalReason()}</strong> {event.externalReason}</p> : null}
            <p>{event.noticeQueuedAt ? t.historyNoticeSent() : t.historyNoticeNotSent()}
              {event.cancelledSubscriptionCount ? ` ${t.accessHistorySubscriptions( { count: event.cancelledSubscriptionCount })}` : ""}</p>
          </Card>
        </li>
      ))}
    </ul>
  );
}
