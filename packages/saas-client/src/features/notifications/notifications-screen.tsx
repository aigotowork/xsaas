"use client";

import { clientNotificationsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { getNotificationInboxAction } from "@xsaas/app/generated/browser/notifications.ts";
import { NotificationIcon as Bell } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { EmptyStateCard } from "../../components/empty-state-card";
import { Badge } from "@xsaas/ui/components/data-display/badge.tsx";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { SidebarTrigger } from "@xsaas/ui/components/navigation/sidebar.tsx";
import { Link, useSearchParams } from "../../runtime/navigation";
import { useHttpRead } from "../../runtime/use-http-read";
import { HttpResource } from "../../runtime/product-session";
import { ReadNotificationButton } from "./components/read-notification-button";

/** @aiPurpose Read the current user's actual inbox and unread count over cookie HTTP.
 * @aiUsage Mount at /notifications; pagination and unread filters remain in the URL. */
export function NotificationsScreen() {
  const locale = useLocale();
  const query = useSearchParams();
  const unreadOnly = query.get("unread") === "true";
  const cursor = query.get("cursor") ?? undefined;
  const state = useHttpRead({ key: `inbox:${locale}:${query}`, workspaceId: null, read: (options) => getNotificationInboxAction({ locale, cursor, unreadOnly }, options) });
  return <HttpResource state={state}>{(data) => <InboxView data={data} unreadOnly={unreadOnly} />}</HttpResource>;
}

function InboxView({ data, unreadOnly }: { data: NonNullable<NonNullable<Awaited<ReturnType<typeof getNotificationInboxAction>>>["data"]>; unreadOnly: boolean }) {
  const { page, unreadCount } = data;
  const locale = useLocale();
  const t = useMessages(clientNotificationsMessages);
  const dateTime = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
  return (
    <section className="flex min-w-0 flex-col gap-6 p-4 md:p-8">
      <header className="flex flex-wrap items-center gap-4">
        <SidebarTrigger />
        <div className="flex-1">
          <h1 className="text-2xl font-semibold">{t.title()}</h1>
          <p className="text-muted-foreground">{t.unreadCount( { count: unreadCount })}</p>
        </div>
        <nav aria-label={t.filters()} className="flex gap-2">
          <Button variant={unreadOnly ? "outline" : "secondary"} render={<Link href="/notifications" />}
            aria-current={unreadOnly ? undefined : "page"}>{t.all()}</Button>
          <Button variant={unreadOnly ? "secondary" : "outline"}
            render={<Link href="/notifications?unread=true" />}
            aria-current={unreadOnly ? "page" : undefined}>{t.unread()}</Button>
        </nav>
      </header>
      {page.items.length === 0 && <EmptyStateCard icon={Bell} title={t.emptyTitle()}
        description={t.format(unreadOnly ? "emptyUnread" : "emptyDescription")} />}
      {page.items.map((notification) => (
        <Card key={notification.notificationId}>
          <CardHeader>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{t.format(notification.category)}</Badge>
              {!notification.readAt && <Badge>{t.unread()}</Badge>}
            </div>
            <CardTitle className="break-words">{notification.title}</CardTitle>
            <CardDescription><time dateTime={notification.publishedAt}>{dateTime.format(new Date(notification.publishedAt))}</time></CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <p className="whitespace-pre-wrap break-words">{notification.body}</p>
            <div className="flex flex-wrap gap-2">
              {!notification.readAt && <ReadNotificationButton notificationId={notification.notificationId} />}
              {notification.target && <ReadNotificationButton notificationId={notification.notificationId} target={notification.target} />}
              {notification.readAt && <span className="text-sm text-muted-foreground">{t.read()}</span>}
            </div>
          </CardContent>
        </Card>
      ))}
      {page.nextCursor && <Button variant="outline" render={<Link
        href={`/notifications?cursor=${encodeURIComponent(page.nextCursor)}${unreadOnly ? "&unread=true" : ""}`} />}>{t.next()}</Button>}
    </section>
  );
}
