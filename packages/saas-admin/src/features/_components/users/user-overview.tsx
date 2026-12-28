"use client";
/** @aiPurpose Present account identity, authentication facts and passkey evidence without interactive state. */

import { Suspense } from "react";
import { Avatar, Card, Collapse, Descriptions, Empty, Skeleton, Space, Tag } from "antd";
import type { AdminUserDetail } from "@xsaas/saas-server/modules/account/administration/index.ts";
import { clientAdminUsersMessages, type ClientAdminUsersMessages } from "@xsaas/app/generated/i18n/messages.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { formatDateTime } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";
import { getInitials } from "@xsaas/saas-server/runtime/utils/formatting/name-initials.ts";
import { UserOverviewLayout } from "./layouts/user-overview-layout";
import { UserAuthenticationMethods } from "./identity/user-authentication-methods";

/** @aiPurpose Make account status and relevant identity facts readable before the slower access reads. @aiUsage Pass the server-projected user; hashes and secrets never enter this contract. */
export function UserOverview({ user }: { user: AdminUserDetail }) {
  const t = useMessages(clientAdminUsersMessages);
  const locale = useLocale();
  return (
    <UserOverviewLayout
      identity={<UserIdentity user={user} messages={t} />}
      contact={<UserContactInformation user={user} messages={t} />}
      account={<Card title={t.accountDetails()}>
        <Descriptions column={1} items={[
              { key: "created", label: t.created(), children: formatDateTime(user.createdAt, locale) },
              { key: "active", label: t.lastActive(), children: user.lastActiveAt ? formatDateTime(user.lastActiveAt, locale) : t.never() },
              { key: "updated", label: t.lastUpdated(), children: formatDateTime(user.updatedAt, locale) },
              ...(user.emailVerifiedAt ? [{ key: "verified", label: t.emailVerified(), children: formatDateTime(user.emailVerifiedAt, locale) }] : []),
        ]} />
      </Card>}
      passkeys={<Space direction="vertical" size="middle" className="w-full">
        <Suspense fallback={<Skeleton active />}>
          <UserAuthenticationMethods userId={user.id} passkeyCount={user.passkeys.length} />
        </Suspense>
        <UserPasskeys user={user} locale={locale} messages={t} />
      </Space>}
    />
  );
}

function UserIdentity({ user, messages: t }: { user: AdminUserDetail; messages: ClientAdminUsersMessages }) {
  const name = user.name || [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email || t.detailTitle();
  const accountStatus = user.emailVerified ? "active" : "inactive";
  const accessColor = user.bannedAt ? "error" : user.emailVerified ? "success" : "warning";
  return (
    <Space wrap align="center">
      <Avatar size={48} src={user.avatar || undefined} alt={name}>{getInitials(name)}</Avatar>
      <Tag color={user.role === "admin" ? "blue" : undefined}>{t.role({ role: user.role })}</Tag>
      <Tag color={accessColor}>{user.bannedAt ? t.banned() : t.accountStatus({ status: accountStatus })}</Tag>
      <Tag color={user.emailVerified ? "success" : "warning"}>{user.emailVerified ? t.verified() : t.unverified()}</Tag>
    </Space>
  );
}

function UserContactInformation({ user, messages: t }: { user: AdminUserDetail; messages: ClientAdminUsersMessages }) {
  return (
    <Card title={t.contactInformation()} style={{ height: "100%" }}>
      <Descriptions column={1} items={[
        { key: "email", label: t.email(), children: user.email || t.noEmail() },
        { key: "firstName", label: t.firstName(), children: user.firstName || t.notProvided() },
        { key: "lastName", label: t.lastName(), children: user.lastName || t.notProvided() },
        ...(user.signUpIpAddress ? [{ key: "ip", label: t.signUpIpAddress(), children: <code>{user.signUpIpAddress}</code> }] : []),
      ]} />
    </Card>
  );
}

function UserPasskeys({ user, locale, messages: t }: { user: AdminUserDetail; locale: Locale; messages: ClientAdminUsersMessages }) {
  return (
    <Collapse items={[{ key: "passkeys", label: t.passkeys({ count: user.passkeys.length }), children:
    user.passkeys.length === 0 ? <Empty description={t.noPasskeys()} /> : (
      <Space direction="vertical" size="middle" style={{ width: "100%" }}>
        {user.passkeys.map((passkey) => (
          <Descriptions key={passkey.id} title={passkey.name || t.passkey()} size="small" column={{ xs: 1, sm: 2 }} items={[
            { key: "created", label: t.created(), children: formatDateTime(passkey.createdAt, locale) },
            { key: "counter", label: t.counter(), children: passkey.counter },
            ...(passkey.aaguid ? [{ key: "aaguid", label: t.aaguid(), children: <code>{passkey.aaguid}</code> }] : []),
            { key: "device", label: t.device(), children: passkey.deviceType },
          ]} />
        ))}
      </Space>
    )
    }]} />
  );
}
