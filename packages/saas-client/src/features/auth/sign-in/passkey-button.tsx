"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { ApiKeyIcon as KeyIcon } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { useNavigateAfterAuth } from "@xsaas/saas-client/hooks/use-navigate-after-auth.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientAuthSignInMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { authClient } from "@xsaas/saas-server/modules/identity/auth/client.ts";

/** @aiPurpose Start native passkey sign-in and navigate after session creation.
 * @aiUsage Supply the permitted post-sign-in target under the authentication message scope. */
export function PasskeyAuthenticationButton({ redirectPath, documentOrigin }: { redirectPath: string; documentOrigin?: string }) {
  const navigateAfterAuth = useNavigateAfterAuth();
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const t = useMessages(clientAuthSignInMessages);

  async function signIn() {
    setIsAuthenticating(true);
    try {
      const result = await authClient.signIn.passkey();
      if (result.error || !result.data) {
        const code = result.error && "code" in result.error ? result.error.code : null;
        toast.error(code === "ACCOUNT_BANNED" || code === "USER_BANNED"
          ? t.errorAccountSuspended()
          : t.toastPasskeyAuthError());
        return;
      }

      const user = result.data.user;
      const preferredLocale = "preferredLocale" in user && typeof user.preferredLocale === "string"
        && isKnownLocale(user.preferredLocale) ? user.preferredLocale : null;
      toast.success(t.toastAuthSuccess());
      navigateAfterAuth({ redirectPath, documentOrigin, preferredLocale });
    } catch {
      toast.error(t.toastPasskeyAuthError());
    } finally {
      setIsAuthenticating(false);
    }
  }

  return (
    <Button type="button" onClick={signIn} className="w-full" disabled={isAuthenticating}>
      <KeyIcon data-icon="inline-start" />
      {isAuthenticating ? t.authenticatingPasskey() : t.signInWithPasskey()}
    </Button>
  );
}
