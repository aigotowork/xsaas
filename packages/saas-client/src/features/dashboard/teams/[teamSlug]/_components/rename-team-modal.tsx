"use client";
import { clientCommonMessages, clientDashboardTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useState } from "react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@xsaas/ui/components/overlays/dialog.tsx";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import { updateTeamAction } from "@xsaas/app/generated/browser/teams.ts";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@xsaas/ui/components/forms/form.tsx";
import { renameTeamSchema, type RenameTeamSchema } from "@xsaas/saas-server/modules/identity/schemas/team.schema.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";

interface RenameTeamModalProps {
  teamId: string;
  currentName: string;
  trigger: React.ReactElement;
}

/** @aiPurpose Rename one authorized workspace without changing its stable slug.
 * @aiUsage Supply the current name, teamId and accessible trigger under validation providers. */
export function RenameTeamModal({ teamId, currentName, trigger }: RenameTeamModalProps) {
  const t = useMessages(clientDashboardTeamsMessages);
  const tCommon = useMessages(clientCommonMessages);
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const form = useForm<RenameTeamSchema>({
    resolver: zodResolver(renameTeamSchema),
    defaultValues: {
      teamId,
      name: currentName,
    },
  });

  const { execute, isExecuting } = useAppAction({
    action: updateTeamAction,
    feedback: {
      loading: t.toastRenaming(),
      success: t.toastRenameSuccess(),
      error: t.toastRenameError(),
    },
    onSuccess: ({ data }) => {
      // Reset to the persisted name so reopening the dialog shows the new value.
      form.reset({ teamId, name: data?.name ?? currentName });
      router.refresh();
      setOpen(false);
    },
  });

  const nextName = form.watch("name")?.trim() ?? "";
  const isUnchanged = nextName === currentName.trim();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent closeLabel={tCommon.close()} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t.renameModalTitle()}</DialogTitle>
          <DialogDescription>{t.renameModalUrlNote()}</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form method="post" onSubmit={form.handleSubmit(({ teamId, name }) => execute({ params: { teamId }, body: { name } }))} className="space-y-4 pt-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.renameNameLabel()}</FormLabel>
                  <FormControl>
                    <Input placeholder={t.formNamePlaceholder()} {...field} />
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

              <Button type="submit" disabled={isExecuting || isUnchanged}>
                {t.renameTeam()}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
