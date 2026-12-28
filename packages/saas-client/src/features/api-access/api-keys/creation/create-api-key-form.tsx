/** @aiPurpose Validate and issue a credential within the route’s fixed audience. */
"use client";
import { clientCommonMessages, clientSettingsApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { API_KEY_NAME_MAX_LENGTH } from "@xsaas/app/config/constants.ts";

import { createApiKeyAction } from "@xsaas/app/generated/browser/api-keys.ts";
import { ApiKeyExpirySelect } from "@xsaas/saas-client/features/api-access/api-keys/creation/api-key-expiry-select.tsx";
import { ScopePicker } from "@xsaas/saas-client/features/api-access/api-keys/permissions/scope-picker.tsx";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@xsaas/ui/components/overlays/dialog.tsx";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@xsaas/ui/components/forms/form.tsx";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import { createApiKeySchema, type CreateApiKeySchema } from "@xsaas/saas-server/modules/identity/schemas/api-key.schema.ts";

const DEFAULT_EXPIRY_DAYS = 90;

/** @aiPurpose Submit one bounded name, explicit grants and expiry.
 * @aiUsage Keep mounted through errors; report pending to prevent dismissal and deliver success directly to the ephemeral dialog.
 */
export function CreateApiKeyForm({
  teamId,
  teamName,
  onCreated,
  onPendingChange,
}: {
  teamId?: string;
  teamName?: string;
  onCreated: (delivery: NonNullable<Awaited<ReturnType<typeof createApiKeyAction>>["data"]>) => void;
  onPendingChange: (pending: boolean) => void;
}) {
  const t = useMessages(clientSettingsApiKeysMessages);
  const tCommon = useMessages(clientCommonMessages);

  const form = useForm<CreateApiKeySchema>({
    resolver: zodResolver(createApiKeySchema),
    defaultValues: { name: "", scopes: [], teamId, expiresInDays: DEFAULT_EXPIRY_DAYS },
  });

  const { execute, isExecuting } = useAppAction({
    action: createApiKeyAction,
    feedback: { error: t.toastCreateError() },
    onExecute: () => {
      form.clearErrors("root");
      onPendingChange(true);
    },
    onSettled: () => onPendingChange(false),
    onError: ({ error }) => {
      form.setError("root", { message: error.serverError?.message || t.toastCreateError() });
    },
    onSuccess: ({ data }) => {
      if (!data?.secret) {
        form.setError("root", { message: t.toastCreateError() });
        return;
      }
      toast.success(t.toastCreateSuccess());
      onCreated(data);
      form.reset({ name: "", scopes: [], teamId, expiresInDays: DEFAULT_EXPIRY_DAYS });
    },
  });

  const selectedScopes = form.watch("scopes") ?? [];

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t.createDialogTitle()}</DialogTitle>
        <DialogDescription>{t.createDialogDescription()}</DialogDescription>
      </DialogHeader>

      <Form {...form}>
        <form
          method="post"
          onSubmit={form.handleSubmit((values) => execute({ body: { ...values, teamId } }))}
          className="flex flex-col gap-5 pt-2"
          aria-busy={isExecuting}
        >
          <p className="text-sm text-muted-foreground">{teamId ? t.teamContext({ team: teamName ?? teamId }) : t.accountContext()}</p>
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t.nameLabel()}</FormLabel>
                <FormControl>
                  <Input placeholder={t.namePlaceholder()} maxLength={API_KEY_NAME_MAX_LENGTH} disabled={isExecuting} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="scopes"
            render={() => (
              <ScopePicker
                teamId={teamId}
                disabled={isExecuting}
                selectedScopes={selectedScopes}
                onChange={(scopes) =>
                  form.setValue("scopes", scopes, { shouldValidate: true, shouldDirty: true })
                }
              />
            )}
          />

          <FormField
            control={form.control}
            name="expiresInDays"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t.expiryLabel()}</FormLabel>
                <ApiKeyExpirySelect
                  disabled={isExecuting}
                  value={field.value}
                  onChange={field.onChange}
                  label={t.expiryLabel()}
                  neverLabel={t.expiryNever()}
                  formatDays={(days) => t.expiryDays({ days })}
                />
                <FormMessage />
              </FormItem>
            )}
          />

          {form.formState.errors.root ? (
            <div role="alert" className="text-sm text-destructive">
              <p>{form.formState.errors.root.message}</p>
              <p>{t.lostSecretRecovery()}</p>
            </div>
          ) : null}
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" disabled={isExecuting} />}>
              {tCommon.cancel()}
            </DialogClose>
            <Button type="submit" disabled={isExecuting}>
              {isExecuting ? t.creating() : t.createButton()}
            </Button>
          </DialogFooter>
        </form>
      </Form>
    </>
  );
}
