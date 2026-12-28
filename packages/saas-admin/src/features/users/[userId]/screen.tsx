import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";
/** @aiPurpose Compose account facts, streamed access handling and related credentials under the shared admin page. */
import { Suspense } from "react";
import { Button, Skeleton, Space } from "antd";
import { notFound } from "@xsaas/saas-admin/runtime/errors.ts";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { clientAdminUsersMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { getPathname, Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { UserCredentialsSection } from "../../_components/users/user-credentials-section";
import { UserBanSection } from "../../_components/users/access/user-ban-section";
import { UserOverview } from "../../_components/users/user-overview";
import { UserIdentitySection } from "../../_components/users/identity/user-identity-section";
import { userListReturnHref } from "../../_components/users/user-list-scope";

/** @aiPurpose Handle one identity and its related access without losing the collection scope. @aiUsage Resolve the route user; contact destinations receive the real user ID and recheck authority. */
export async function loadScreen({ params, searchParams, locale: contextLocale, signal }: AdminScreenInput) {
  const { userId } = params;
  const [user, t] = await Promise.all([
    browserActionClient.getAdminUserDetail({ userId }, { signal }), getMessages({ locale: contextLocale, module: clientAdminUsersMessages }),
  ]);
  const locale = contextLocale;
  const query = searchParams;
  if (!user) {
    notFound();
  }
  const displayName = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email || t.detailTitle();
  const listHref = userListReturnHref(query);
  return (
    <AdminPage
      title={displayName}
      description={t.userId( { id: user.id })}
      variant="detail"
      breadcrumbs={[{ title: t.admin(), href: "/admin" }, { title: t.title(), href: listHref }, { title: displayName }]}
      extra={
        <Space wrap>
          <Link href={listHref}>{t.backToUsers()}</Link>
          {user.email && user.emailVerified ? <Button href={getPathname({ href: `/admin/mail/compose?userId=${encodeURIComponent(user.id)}`, locale })}>{t.sendEmail()}</Button> : null}
          {!user.bannedAt ? <Button href={getPathname({ href: `/admin/notifications?userId=${encodeURIComponent(user.id)}`, locale })}>{t.sendNotification()}</Button> : null}
        </Space>
      }
    >
      <Space direction="vertical" size="large" className="w-full">
        <UserOverview user={user} />
        <Suspense fallback={<Skeleton active />}>
          <UserIdentitySection userId={user.id} email={user.email} />
        </Suspense>
        <Suspense fallback={<Skeleton active />}>
          <UserBanSection userId={user.id} />
        </Suspense>
        <Suspense fallback={<Skeleton active />}>
          <UserCredentialsSection userId={user.id} />
        </Suspense>
      </Space>
    </AdminPage>
  );
}

