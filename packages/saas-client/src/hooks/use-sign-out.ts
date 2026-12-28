import { clientSettingsNavMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { signOutAction } from "@xsaas/app/generated/browser/identity.ts";
import { toast } from "sonner";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { getPathname } from "@xsaas/saas-client/runtime/navigation.tsx";

/** Revoke the cookie session before clearing browser identity and leaving the workspace. */
export function useSignOut() {
  const { clearSession } = useSessionStore();
  const locale = useLocale();
  const t = useMessages(clientSettingsNavMessages);

  async function signOut() {
    const toastId = toast.loading(t.toastSigningOut());

    try {
      const { serverError } = await signOutAction();

      if (serverError) {
        throw new Error(serverError.message || t.toastSignOutError());
      }

      clearSession({ reason: "sign-out" });
      toast.dismiss(toastId);
      // Full reload clears client state while preserving the current locale.
      window.location.replace(getPathname({ href: "/", locale }));
    } catch (error) {
      toast.dismiss(toastId);
      toast.error(error instanceof Error ? error.message : t.toastSignOutError());
    }
  }

  return { signOut };
}
