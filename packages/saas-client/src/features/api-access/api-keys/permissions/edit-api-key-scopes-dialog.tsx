/** @aiPurpose Replace explicit grants while retaining failed edits in their existing context. */
"use client";
import { clientCommonMessages, clientSettingsApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { updateApiKeyAction } from "@xsaas/app/generated/browser/api-keys.ts";
import { ScopePicker } from "@xsaas/saas-client/features/api-access/api-keys/permissions/scope-picker.tsx";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@xsaas/ui/components/overlays/dialog.tsx";
import { Form, FormField } from "@xsaas/ui/components/forms/form.tsx";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import type { PublicApiKeySummary } from "@xsaas/saas-server/modules/api-keys/index.ts";
import { updateApiKeyScopesSchema, type UpdateApiKeyScopesSchema } from "@xsaas/saas-server/modules/identity/schemas/api-key.schema.ts";

/**
 * Re-grants an existing key. The name and expiry stay fixed: re-scoping narrows or widens what a
 * live secret can do, while extending its life without re-issuing it is a different decision.
 */
/** @aiPurpose Replace explicit grants while retaining failed edits in their existing context.
 * @aiUsage Pass a public key summary and feature availability; the submitted set replaces all grants.
 */
export function EditApiKeyScopesDialog({ apiKey, teamName, disabled = false }: { apiKey: PublicApiKeySummary; teamName?: string; disabled?: boolean }) {
  const t = useMessages(clientSettingsApiKeysMessages);
  const tCommon = useMessages(clientCommonMessages);
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);

  // The summary already holds only the scopes the key can exercise, so saving an untouched form
  // repairs a key issued before account-only scopes were refused on a team key.
  const currentScopes = apiKey.scopes;

  const form = useForm<UpdateApiKeyScopesSchema>({
    resolver: zodResolver(updateApiKeyScopesSchema),
    defaultValues: { keyId: apiKey.id, scopes: currentScopes },
  });

  const { execute, isExecuting } = useAppAction({
    action: updateApiKeyAction,
    feedback: { error: t.toastUpdateScopesError() },
    onExecute: () => form.clearErrors("root"),
    onError: ({ error }) => {
      form.setError("root", { message: error.serverError?.message || t.toastUpdateScopesError() });
    },
    onSuccess: ({ data }) => {
      if (!data) {
        form.setError("root", { message: t.toastUpdateScopesError() });
        return;
      }
      toast.success(t.toastUpdateScopesSuccess());
      setIsOpen(false);
      router.refresh();
    },
  });

  const selectedScopes = form.watch("scopes") ?? [];
  const addedScopes = selectedScopes.filter((scope) => !currentScopes.includes(scope));
  const removedScopes = currentScopes.filter((scope) => !selectedScopes.includes(scope));

  function openChange(open: boolean): void {
    if (isExecuting) {
      return;
    }
    setIsOpen(open);

    // Reopening starts from the latest server summary, including another completed edit.
    if (open) {
      form.reset({ keyId: apiKey.id, scopes: currentScopes });
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={openChange}>
      <DialogTrigger disabled={disabled} render={<Button size="sm" variant="ghost" />}>
        {t.editScopes()}
      </DialogTrigger>
      <DialogContent closeLabel={tCommon.close()} className="left-0 top-0 h-dvh w-full max-w-none translate-x-0 translate-y-0 rounded-none sm:left-1/2 sm:top-1/2 sm:h-auto sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 [&>button]:hidden">
        <DialogHeader>
          <DialogTitle>{t.editScopesDialogTitle()}</DialogTitle>
          <DialogDescription>{t.editScopesDialogDescription()}</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form method="post" onSubmit={form.handleSubmit(({ keyId, scopes }) => execute({ params: { keyId }, body: { scopes } }))} className="flex flex-col gap-5 pt-2" aria-busy={isExecuting}>
            <p className="text-sm text-muted-foreground">{apiKey.name} · {apiKey.teamId ? t.teamContext({ team: teamName ?? apiKey.teamId }) : t.accountContext()}</p>
            <FormField
              control={form.control}
              name="scopes"
              render={() => (
                <ScopePicker
                  teamId={apiKey.teamId}
                  disabled={isExecuting || disabled}
                  selectedScopes={selectedScopes}
                  onChange={(scopes) =>
                    form.setValue("scopes", scopes, { shouldValidate: true, shouldDirty: true })
                  }
                />
              )}
            />

            <div role="status" className="flex flex-col gap-2 text-sm text-muted-foreground">
              <p>{t.scopeChanges({ added: addedScopes.length, removed: removedScopes.length })}</p>
              <p>{t.addedScopes({ scopes: addedScopes.join(", ") || t.noScopeChanges() })}</p>
              <p>{t.removedScopes({ scopes: removedScopes.join(", ") || t.noScopeChanges() })}</p>
            </div>
            {form.formState.errors.root ? <p role="alert" className="text-sm text-destructive">{form.formState.errors.root.message}</p> : null}
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" disabled={isExecuting} />}>
                {tCommon.cancel()}
              </DialogClose>
              <Button type="submit" disabled={isExecuting || disabled}>
                {isExecuting ? t.savingScopes() : t.saveScopes()}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
