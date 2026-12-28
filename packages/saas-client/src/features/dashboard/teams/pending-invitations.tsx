/** @aiPurpose Keep invitation acceptance local while the server owns invitation loading. */
"use client";
import { clientDashboardTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useState } from "react";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { TeamIcon as Users } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { CompleteIcon as CheckCircle } from "@xsaas/ui/assets/families/icons/feedback.ts";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { acceptInvitationAction } from "@xsaas/app/generated/browser/workspaces.ts";
import type { PendingUserInvitation } from "@xsaas/saas-server/modules/teams/index.ts";
import { toast } from "sonner";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";

/** @aiPurpose Present server-admitted invitations and immediate acceptance feedback. @aiUsage Pass the current server list; refreshes supply new invitations without a mount-time read Action. */
export function PendingInvitations({ invitations }: { invitations: PendingUserInvitation[] }) {
  const [acceptedIds, setAcceptedIds] = useState<string[]>([]);
  const pendingInvitations = invitations.filter((invitation) => !acceptedIds.includes(invitation.id));
  const router = useRouter();
  const t = useMessages(clientDashboardTeamsMessages);

  const acceptAction = useAction(acceptInvitationAction, {
    onSuccess: ({ input }) => {
      toast.success(t.joinedTeamSuccess());

      setAcceptedIds((previous) => [...previous, input.invitationId]);

      // Refresh the page to show the new team
      router.refresh();
    },
    onError: ({ error }) => {
      toast.error(error.serverError?.message || t.acceptInvitationError());
    }
  });

  if (pendingInvitations.length === 0) {
    return null;
  }

  return (
    <Card className="mb-8 border-orange-200 dark:border-orange-900 bg-orange-50 dark:bg-orange-950/20">
      <CardHeader>
        <CardTitle className="text-xl">{t.pendingInvitationsTitle()}</CardTitle>
        <CardDescription>
          {t.pendingInvitationsDescription()}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {pendingInvitations.map((invitation) => {
          const isAccepting =
            acceptAction.isExecuting && acceptAction.input?.invitationId === invitation.id;

          return (
            <div key={invitation.id} className="flex items-center justify-between p-3 bg-background rounded-md border">
              <div className="flex items-center gap-3">
                {invitation.team.avatarUrl ? (
                  <div className="h-10 w-10 rounded-md overflow-hidden">
                    {/* oxlint-disable-next-line nextjs/no-img-element */}
                    <img
                      src={invitation.team.avatarUrl}
                      alt={t.logoAlt( { name: invitation.team.name })}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-md bg-muted">
                    <Users className="h-5 w-5" />
                  </div>
                )}
                <div>
                  <h3 className="font-medium">{invitation.team.name}</h3>
                  <p className="text-sm text-muted-foreground">
                    {t.invitedBy( { name: `${invitation.invitedBy.firstName || ''} ${invitation.invitedBy.lastName || ''}`.trim() })}
                  </p>
                </div>
              </div>
              <Button
                onClick={() => acceptAction.execute({ invitationId: invitation.id })}
                disabled={isAccepting}
                size="sm"
              >
                {isAccepting ? (
                  t.accepting()
                ) : (
                  <>
                    <CheckCircle className="mr-2 h-4 w-4" />
                    {t.accept()}
                  </>
                )}
              </Button>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
