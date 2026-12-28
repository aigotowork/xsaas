/** @aiPurpose Validate one invitation draft and prevent duplicate in-flight submissions. */
"use client";
import { clientCommonMessages, clientDashboardTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogClose } from "@xsaas/ui/components/overlays/dialog.tsx";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import { createTeamInvitationAction } from "@xsaas/app/generated/browser/teams.ts";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@xsaas/ui/components/forms/form.tsx";
import { inviteMemberFormSchema, type InviteMemberFormSchema } from "@xsaas/saas-server/modules/identity/schemas/team-membership.schema.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";

type FormValues = InviteMemberFormSchema;

interface InviteMemberModalProps {
  teamId: string;
  trigger: React.ReactElement;
  onInviteSuccess?: () => void;
}

/** @aiPurpose Invite a member from a team-scoped dialog. @aiUsage Pass an accessible trigger and optional post-success callback. */
export function InviteMemberModal({ teamId, trigger, onInviteSuccess }: InviteMemberModalProps) {
  const t = useMessages(clientDashboardTeamsMessages);
  const tCommon = useMessages(clientCommonMessages);
  const router = useRouter();
  const [open, setOpen] = useState(false);

  // Initialize react-hook-form
  const form = useForm<FormValues>({
    resolver: zodResolver(inviteMemberFormSchema),
    defaultValues: {
      email: ""
    }
  });

  const { execute, isExecuting } = useAppAction({
    action: createTeamInvitationAction,
    feedback: {
      loading: t.toastSendingInvite(),
      success: t.toastInviteSuccess(),
      error: t.toastInviteError(),
    },
    onError: ({ error }) => {
      console.error("Invite error:", error);
    },
    onSuccess: () => {
      form.reset();
      router.refresh();

      if (onInviteSuccess) {
        onInviteSuccess();
      }

      // Close the modal after a short delay
      setTimeout(() => {
        setOpen(false);
      }, 1500);
    }
  });

  const onSubmit = async (data: FormValues) => {
    execute({
      params: { teamId },
      body: { email: data.email,
      roleId: "member", // Default role
      isSystemRole: true },
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent closeLabel={tCommon.close()} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t.inviteModalTitle()}</DialogTitle>
        </DialogHeader>

        <Form {...form}>
          <form method="post" onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pt-4">
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.inviteEmailLabel()}</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      placeholder={t.inviteEmailPlaceholder()}
                      disabled={isExecuting}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end gap-2 pt-2">
              <DialogClose
                render={<Button type="button" variant="outline" />}
              >
                {tCommon.cancel()}
              </DialogClose>

              <Button type="submit" disabled={isExecuting}>
                {t.sendInvitation()}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
