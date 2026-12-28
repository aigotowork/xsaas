"use client";
import { clientDashboardTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import { DiscardIcon as TrashIcon } from "@xsaas/ui/assets/families/icons/actions.ts";

import { revokeTeamInvitationAction } from "@xsaas/app/generated/browser/teams.ts";
import { ConfirmDestructiveDialog } from "@xsaas/saas-client/components/confirm-destructive-dialog.tsx";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import type { RevokeTeamInvitationSchema } from "@xsaas/saas-server/modules/identity/schemas/team-membership.schema.ts";

interface RevokeInvitationButtonProps extends RevokeTeamInvitationSchema {
  email: string;
}

/** @aiPurpose Confirm and revoke one authorized team invitation.
 * @aiUsage Supply team and invitation IDs; completion refreshes the native management snapshot. */
export function RevokeInvitationButton({
  email,
  invitationId,
  teamId,
}: RevokeInvitationButtonProps) {
  const t = useMessages(clientDashboardTeamsMessages);
  const router = useRouter();

  const { executeAsync: revokeInvitation } = useAppAction({
    action: revokeTeamInvitationAction,
    feedback: {
      success: t.toastRevokeInvitationSuccess(),
      error: t.toastRevokeInvitationError(),
    },
    onSuccess: () => {
      router.refresh();
    },
  });

  return (
    <ConfirmDestructiveDialog
      trigger={
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20"
        />
      }
      triggerLabel={
        <>
          <TrashIcon className="h-4 w-4" />
          <span className="sr-only">{t.revokeInvitationFor( { email })}</span>
        </>
      }
      title={t.revokeInvitationTitle()}
      description={t.revokeInvitationDescription( { email })}
      confirmLabel={t.revokeInvitation()}
      pendingLabel={t.revokingInvitation()}
      onConfirm={() => revokeInvitation({ params: { teamId, invitationId } })}
    />
  );
}
