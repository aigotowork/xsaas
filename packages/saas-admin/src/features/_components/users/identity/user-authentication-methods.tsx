"use client";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import { rethrowAdminAdmission } from "@xsaas/saas-admin/runtime/errors.ts";
import { useAdminRead } from "@xsaas/saas-admin/runtime/use-admin-read.ts";
/** @aiPurpose Present installed incoming authentication methods separately from access state. */
import { Alert, Card, Descriptions, Space, Tag } from "antd";
import { clientAdminUserDetailMessages, clientAdminUsersMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";

/** @aiPurpose Explain password, social/OIDC and Passkey presence using safe native evidence. @aiUsage The HTTP read derives the authoritative Passkey count; failures stay distinct from absent methods. */
export function UserAuthenticationMethods({ userId }: { userId: string; passkeyCount: number }) {
  const t = useMessages(clientAdminUserDetailMessages);
  const usersT = useMessages(clientAdminUsersMessages);
  const methods = useAdminRead({ key: ["user-authentication-methods", userId], read: (signal) =>
    browserActionClient.getAdminUserAuthenticationMethods({ userId }, { signal }).catch((error: unknown) => {
      rethrowAdminAdmission(error);
      return null;
    }),
  });
  if (!methods) {
    return <Alert type="error" showIcon message={t.authReadFailed()} />;
  }
  const items = methods.map((method) => ({
    key: method.id,
    label: method.kind === "password" ? usersT.password() : method.kind === "passkey" ? usersT.passkey() : method.name,
    children: <Space wrap>
      <Tag color={method.count > 0 ? "success" : undefined}>{method.count > 0 ? t.authRegisteredCount({ count: String(method.count) }) : t.authNotRegistered()}</Tag>
      {method.kind === "provider" && !method.available ? <Tag color="warning">{t.authChannelUnavailable()}</Tag> : null}
      {method.providerType === "oidc" ? <Tag>{t.authMethodName({ method: method.providerType })}</Tag> : null}
    </Space>,
  }));
  return <Card title={t.authMethodsTitle()}>
    <Descriptions size="small" column={{ xs: 1, md: 2 }} items={items} />
    <p>{t.authMethodsNote()}</p>
  </Card>;
}
