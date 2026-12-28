"use client";

import { useState } from "react";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { toast } from "sonner";
import { revokeApiKeyAction } from "@xsaas/app/generated/browser/api-keys.ts";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@xsaas/ui/components/overlays/dialog.tsx";
import { useAppAction } from "@xsaas/saas-client/hooks/use-app-action.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientCommonMessages, clientSettingsApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";
import type { PublicApiKeySummary } from "@xsaas/saas-server/modules/api-keys/index.ts";

/** @aiPurpose Confirm revocation of one account or workspace API key.
 * @aiUsage Supply public key metadata; failure retains the confirmation and completion refreshes HTTP reads. */
export function RevokeApiKeyDialog({ apiKey }: { apiKey: PublicApiKeySummary }) {
  const t = useMessages(clientSettingsApiKeysMessages);
  const tCommon = useMessages(clientCommonMessages);
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const { execute, isExecuting } = useAppAction({
    action: revokeApiKeyAction,
    feedback: { error: t.toastRevokeError() },
    onExecute: () => setMessage(null),
    onError: ({ error }) => {
      const errorMessage = error.serverError?.message || t.toastRevokeError();
      setMessage(errorMessage);
    },
    onSuccess: ({ data }) => {
      if (!data?.success) {
        setMessage(t.toastRevokeError());
        return;
      }
      setIsOpen(false);
      toast.success(t.toastRevokeSuccess());
      router.refresh();
    },
  });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => {
      if (!isExecuting) {
        setIsOpen(open);
        setMessage(null);
      }
    }}>
      <DialogTrigger render={<Button type="button" size="sm" variant="ghost" />}>{t.revoke()}</DialogTrigger>
      <DialogContent closeLabel={tCommon.close()}>
        <DialogHeader>
          <DialogTitle>{t.revokeConfirmTitle()}</DialogTitle>
          <DialogDescription>{t.revokeNamedDescription({ name: apiKey.name })}</DialogDescription>
        </DialogHeader>
        {message ? <p role="alert" className="text-sm text-destructive">{message}</p> : null}
        <DialogFooter>
          <DialogClose disabled={isExecuting} render={<Button type="button" variant="outline" />}>{tCommon.cancel()}</DialogClose>
          <Button type="button" variant="destructive" disabled={isExecuting} onClick={() => execute({ params: { keyId: apiKey.id } })}>
            {isExecuting ? t.revoking() : t.revoke()}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
