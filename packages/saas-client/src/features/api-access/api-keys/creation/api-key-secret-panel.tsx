/** @aiPurpose Present an ephemeral secret with localized copy and acknowledgement feedback. */
"use client";
import { clientCommonMessages, clientSettingsApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { ConfirmIcon as Check, CopyIcon as Copy } from "@xsaas/ui/assets/families/icons/actions.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { ReactNode } from "react";

import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@xsaas/ui/components/overlays/dialog.tsx";
import { useCopyToClipboard } from "@xsaas/saas-client/hooks/use-copy-to-clipboard.ts";

/**
 * The one-time secret reveal: header, the secret itself, a scrollable slot for whatever quickstart
 * suits the credential, and the copy/done footer.
 *
 * The secret lives in the caller's client state and disappears with its dialog, so nothing can
 * render it again. `children` is a slot rather than fixed content because the public and internal
 * surfaces point a new key at different endpoints, and showing the wrong ones would be worse than
 * showing none.
 */
/** @aiPurpose Present an ephemeral secret with localized copy and acknowledgement feedback.
 * @aiUsage Mount only during one-time delivery and drop the secret when onDone runs.
 */
export function ApiKeySecretPanel({
  secret,
  title,
  description,
  onDone,
  children,
}: {
  secret: string;
  title: string;
  description: string;
  onDone: () => void;
  /** Connection guidance for the surface this key reaches. */
  children?: ReactNode;
}) {
  const t = useMessages(clientSettingsApiKeysMessages);
  const tCommon = useMessages(clientCommonMessages);
  const { copy, hasCopied } = useCopyToClipboard();

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>

      <div className="rounded-md border bg-muted/50 p-3">
        <code className="break-all font-mono text-sm">{secret}</code>
      </div>

      {children ? (
        <div className="max-h-[45vh] space-y-6 overflow-y-auto pr-1">{children}</div>
      ) : null}

      <DialogFooter className="mt-4">
        <Button type="button" variant="outline" onClick={() => { void copy(secret); }}>
          {hasCopied ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
          {hasCopied ? tCommon.copied() : t.copySecret()}
        </Button>
        <span role="status" className="sr-only">{hasCopied ? tCommon.copied() : ""}</span>
        <Button type="button" onClick={onDone}>{t.secretDone()}</Button>
      </DialogFooter>
    </>
  );
}
