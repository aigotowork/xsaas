"use client";
import { clientSettingsDeviceMessages, clientSettingsSessionsMessages, type ClientSettingsDeviceMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardDescription, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import { revokeMySessionAction } from "@xsaas/app/generated/browser/sessions.ts";
import { Badge } from "@xsaas/ui/components/data-display/badge.tsx";
import { ClientRelativeTime } from "@xsaas/saas-client/components/client-relative-time.tsx";

import { ConfirmDestructiveDialog } from "@xsaas/saas-client/components/confirm-destructive-dialog.tsx";
import React from "react";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { cn } from "@xsaas/ui/lib/utils.ts";
import type { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
type SelfSessionView = Awaited<ReturnType<typeof browserActionClient.getMySessions>>[number];
import { useLocale, useTranslations, useMessages } from "@xsaas/i18n/client.ts";

function getAuthMethodLabel({
  authenticationType,
  t,
}: {
  authenticationType: NonNullable<SelfSessionView["authenticationType"]>;
  t: ReturnType<typeof useTranslations<"Client.Settings.Sessions">>;
}): string {
  switch (authenticationType) {
    case "password":
      return t("authMethodPassword");
    case "passkey":
      return t("authMethodPasskey");
    case "google-oauth":
      return t("authMethodGoogleOauth");
  }

  return authenticationType;
}


/** @aiPurpose Show and revoke the current account sign-in sessions.
 * @aiUsage Supply native getMySessions HTTP views; known UA details are retained and completion revalidates the list. */
export function SessionsClient({ sessions }: { sessions: SelfSessionView[] }) {
  const router = useRouter();
  const locale = useLocale();
  const regionNames = React.useMemo(
    () => new Intl.DisplayNames([locale], { type: "region" }),
    [locale],
  );
  const t = useMessages(clientSettingsSessionsMessages);
  const tDevice = useMessages(clientSettingsDeviceMessages);
  const { executeAsync: deleteSession } = useAppAction({
    action: revokeMySessionAction,
    feedback: {
      success: t.toastDeleteSuccess(),
      error: t.toastDeleteError(),
    },
    onSuccess: () => {
      router.refresh();
    }
  });

  return (
    <div className="space-y-4">
      {sessions.map((session) => (
        <Card key={session.id} className={cn(!session.isCurrentSession ? "bg-card/40" : "border-3 border-primary/20 shadow-lg bg-secondary/30")}>
          <CardHeader>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2">
                  <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                    {session.city && session.country
                      ? `${session.city}, ${regionNames.of(session.country)}`
                      : session.country || t.unknownLocation()}
                    {session.isCurrentSession && <Badge>{t.currentSessionBadge()}</Badge>}
                  </CardTitle>
                  {session?.authenticationType && (
                    <Badge variant='outline'>
                      {t.authenticatedWith( {
                        method: getAuthMethodLabel({
                          authenticationType: session.authenticationType,
                          t: t.format,
                        }),
                      })}
                    </Badge>
                  )}
                  <div className="text-sm text-muted-foreground whitespace-nowrap">
                    &nbsp;· &nbsp;<ClientRelativeTime value={session.createdAt} locale={locale} />
                  </div>
                </div>
                <CardDescription className="text-sm">
                  {getSessionDeviceDescription({ session, t: tDevice })}
                </CardDescription>
              </div>
              <div>
                {!session?.isCurrentSession && (
                  <ConfirmDestructiveDialog
                    trigger={
                      <Button size="sm" variant="destructive" className="w-full sm:w-auto" />
                    }
                    triggerLabel={t.deleteSession()}
                    title={t.deleteSessionConfirmTitle()}
                    description={t.deleteSessionConfirmDescription()}
                    confirmLabel={t.deleteSession()}
                    pendingLabel={t.deletingSession()}
                    onConfirm={() => deleteSession({ params: { sessionId: session.id } })}
                  />
                )}
              </div>
            </div>
          </CardHeader>
        </Card>
      ))}
    </div>
  );
}

function getSessionDeviceDescription({ session, t }: { session: SelfSessionView; t: ClientSettingsDeviceMessages }) {
  const agent = session.parsedUserAgent;
  return t.deviceDescription({
    browserName: agent?.browser.name || t.unknownBrowser(),
    browserVersion: agent?.browser.version || t.unknownVersion(),
    deviceVendor: agent?.device.vendor || t.unknownDevice(),
    deviceModel: agent?.device.model || t.unknownModel(),
    deviceType: agent?.device.type || t.unknownType(),
    osName: agent?.os.name || t.unknownOs(),
    osVersion: agent?.os.version || t.unknownVersion(),
  });
}
