"use client";
import { clientAuthEmailVerificationDialogMessages, clientCommonMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@xsaas/ui/components/overlays/dialog.tsx";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { useAction } from "next-safe-action/hooks";
import { sendVerificationAction } from "@xsaas/app/generated/actions/identity.ts";
import { toast } from "sonner";
import { useState } from "react";
import { EMAIL_VERIFICATION_TOKEN_EXPIRATION_SECONDS } from "@xsaas/app/config/constants.ts";
import { isLocalhost } from "@xsaas/saas-server/runtime/utils/is-local.ts";
import { usePathname } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { Route } from "next";
import { Alert, AlertDescription, AlertTitle } from "@xsaas/ui/components/feedback/alert.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";

const pagesToBypass: Route[] = [
  "/verify-email",
  "/sign-in",
  "/sign-up",
  "/",
  "/privacy",
  "/terms",
  "/reset-password",
  "/forgot-password"
];

/**
 * @aiPurpose Remind unverified signed-in users and coordinate verification email feedback.
 * @aiUsage Mount under the host locale and session providers; bypass authentication and verification routes.
 * @aiBehavior Keep resend availability tied to the native Action result and successful-send cooldown.
 */
export function EmailVerificationDialog() {
  const { session } = useSessionStore();
  const [lastVerificationEmailSentAt, setLastVerificationEmailSentAt] = useState<number | null>(null);
  // Locale-stripped pathname so bypass matches work under `/es/...` prefixes.
  const pathname = usePathname();
  const t = useMessages(clientAuthEmailVerificationDialogMessages);
  const tCommon = useMessages(clientCommonMessages);

  const { execute: sendVerification, status } = useAction(sendVerificationAction, {
    onError: ({ error }) => {
      toast.dismiss();
      toast.error(error.serverError?.message);
    },
    onExecute: () => {
      toast.loading(t.toastSending());
    },
    onSuccess: () => {
      toast.dismiss();
      toast.success(t.toastSent());
      setLastVerificationEmailSentAt(Date.now());
    },
  });

  // Don't show the dialog if the user is not logged in, if their email is already verified,
  // or if we're on the verify-email page
  if (
    !session
    || session.user.emailVerified
    || pagesToBypass.includes(pathname)
  ) {
    return null;
  }

  const canSendAgain = !lastVerificationEmailSentAt || Date.now() - lastVerificationEmailSentAt > 60000; // 1 minute cooldown
  const isLoading = status === "executing";
  const expirationHours = Math.floor(EMAIL_VERIFICATION_TOKEN_EXPIRATION_SECONDS / 3600);

  return (
    <Dialog open modal onOpenChange={(newState) => {
      if (newState === false) {
        toast.warning(t.toastCloseWarning());
      }
    }}>
      <DialogContent closeLabel={tCommon.close()} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t.title()}</DialogTitle>
          <DialogDescription>
            {t.description( { email: session.user.email ?? "", hours: expirationHours })}
          </DialogDescription>
          {isLocalhost && (
            <Alert className="mt-4 mb-2">
              <AlertTitle aria-level={3}>{t.devModeTitle()}</AlertTitle>
              <AlertDescription>
                {t.devModeDescription()}
              </AlertDescription>
            </Alert>
          )}
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <Button
            onClick={() => sendVerification(undefined)}
            disabled={isLoading || !canSendAgain}
          >
            {isLoading
              ? t.sending()
              : !canSendAgain
                ? t.cooldown()
                : t.resend()}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
