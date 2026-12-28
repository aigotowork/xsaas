/** @aiPurpose Confirm authorized member removal and explain protected membership to keyboard users. */
"use client";
import { clientDashboardTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { ConfirmDestructiveDialog } from "@xsaas/saas-client/components/confirm-destructive-dialog.tsx";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { removeTeamMemberAction } from "@xsaas/app/generated/browser/teams.ts";
import { DiscardIcon as TrashIcon } from "@xsaas/ui/assets/families/icons/actions.ts";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@xsaas/ui/components/overlays/tooltip.tsx";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useId, useState } from "react";

interface RemoveMemberButtonProps {
  teamId: string;
  userId: string;
  memberName: string;
  isDisabled?: boolean;
  tooltipText?: string;
}

/** @aiPurpose Remove a named member after confirmation. @aiUsage Pass the parent-resolved protection state; the Action rechecks authority. */
export function RemoveMemberButton({
  teamId,
  userId,
  memberName,
  isDisabled = false,
  tooltipText,
}: RemoveMemberButtonProps) {
  const t = useMessages(clientDashboardTeamsMessages);
  const resolvedTooltipText = tooltipText ?? t.cannotRemoveTooltip();
  const tooltipId = useId();
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const router = useRouter();

  const { executeAsync: removeMember } = useAppAction({
    action: removeTeamMemberAction,
    feedback: {
      success: t.toastRemoveSuccess(),
      error: t.toastRemoveError(),
    },
    onSuccess: () => {
      router.refresh();
    }
  });

  if (isDisabled) {
    return (
      <TooltipProvider delayDuration={300}>
        <Tooltip open={tooltipOpen} onOpenChange={setTooltipOpen}>
          <TooltipTrigger
            aria-describedby={tooltipOpen ? tooltipId : undefined}
            render={
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground cursor-not-allowed opacity-50"
                disabled
                focusableWhenDisabled
              />
            }
          >
            <TrashIcon className="h-4 w-4" />
            <span className="sr-only">{t.cannotRemoveMember()}</span>
          </TooltipTrigger>
          <TooltipContent id={tooltipId} role="tooltip" side="left" sideOffset={5} className="text-sm font-medium">
            {resolvedTooltipText}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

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
          <span className="sr-only">{t.removeMember()}</span>
        </>
      }
      title={t.removeMemberTitle()}
      description={t.removeMemberDescription( { name: memberName })}
      confirmLabel={t.removeMember()}
      pendingLabel={t.removing()}
      onConfirm={() => removeMember({ params: { teamId, userId } })}
    />
  );
}
