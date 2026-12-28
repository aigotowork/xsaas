/** @aiPurpose Own the explicit read mutation and optional authorized business navigation. */
"use client";
import { clientNotificationsMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";

import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { markNotificationReadAction } from "@xsaas/app/generated/browser/notifications.ts";

/** @aiPurpose Mark a receipt before an optional business visit. @aiUsage Pass only a service-validated target. */
export function ReadNotificationButton({ notificationId, target }: {
  notificationId: string;
  target?: string;
}) {
  const t = useMessages(clientNotificationsMessages);
  const router = useRouter();
  const action = useAppAction({
    action: markNotificationReadAction,
    feedback: { error: t.failure() },
    onSuccess: () => {
      if (target) {
        router.push(target);
      }
      router.refresh();
    },
  });
  return (
    <Button size="sm" variant="outline" disabled={action.isPending}
      onClick={() => action.execute({ notificationId })}>
      {action.isPending ? t.saving() : t.format(target ? "openTarget" : "markRead")}
    </Button>
  );
}
