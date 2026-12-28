"use client";
import { clientOAuthMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { TrustedIcon as ShieldCheck } from "@xsaas/ui/assets/families/icons/feedback.ts";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { toast } from "sonner";

import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Spinner } from "@xsaas/ui/components/feedback/spinner.tsx";
import { verifyConsentClientAction } from "@xsaas/app/generated/browser/oauth-consent.ts";

/**
 * Shown only to an admin, and only when verifying the client is the single thing standing between
 * this request and its internal scopes. Verification is a deployment-wide decision, so the copy
 * says so plainly — but the decision belongs here, at the moment an admin is being asked to hand
 * this client administrative access, rather than on a page they have to go and find.
 */
/** @aiPurpose Request native administrator verification before protected consent continues.
 * @aiUsage Supply the native challenge details; success revalidates the active navigation boundary. */
export function AdminVerifyPrompt({
  authQuery,
  clientName,
  scopes,
  describe,
  disabled,
}: {
  authQuery: string;
  clientName: string;
  scopes: string[];
  describe: (scope: string) => string;
  disabled: boolean;
}) {
  const t = useMessages(clientOAuthMessages);
  // The active workspace revalidates its HTTP reads after verification.
  const router = useRouter();

  const { execute, status } = useAction(verifyConsentClientAction, {
    onSuccess: () => {
      toast.success(t.adminVerifyToastSuccess());
      // Re-renders the page so the clamp re-runs server-side and the scopes appear as granted.
      router.refresh();
    },
    onError: ({ error }) => {
      toast.error(error.serverError?.message ?? t.adminVerifyToastError());
    },
  });

  const isVerifying = status === "executing";

  return (
    <div className="space-y-3 rounded-md border border-amber-500/60 bg-amber-500/10 p-3 text-sm">
      <div className="flex gap-3">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-500" />
        <div className="space-y-1">
          <p className="font-medium">{t.adminVerifyTitle( { app: clientName })}</p>
          <p>{t.adminVerifyBody( { app: clientName })}</p>
        </div>
      </div>

      <ul className="space-y-1 pl-7">
        {scopes.map((scope) => (
          <li key={scope}>
            <span className="font-mono text-xs">{scope}</span>
            <span className="block text-xs text-muted-foreground">{describe(scope)}</span>
          </li>
        ))}
      </ul>

      <div className="pl-7">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || isVerifying}
          onClick={() => execute({ authQuery })}
        >
          {isVerifying ? <Spinner className="mr-2 size-4" /> : null}
          {t.adminVerifyButton()}
        </Button>
      </div>
    </div>
  );
}
