"use client";
import { clientDashboardBillingMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { toast } from "sonner";
import { ExternalDestinationIcon as ExternalLink } from "@xsaas/ui/assets/families/icons/navigation.ts";

import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { createBillingPortalSessionAction } from "@xsaas/app/generated/browser/billing.ts";

interface CustomerPortalButtonProps {
  teamId: string;
}

/** @aiPurpose Open the native billing portal for an authorized workspace.
 * @aiUsage Supply the admitted teamId; server policy decides portal access. */
export function CustomerPortalButton({ teamId }: CustomerPortalButtonProps) {
  const t = useMessages(clientDashboardBillingMessages);

  const { execute, isExecuting, hasSucceeded } = useAction(createBillingPortalSessionAction, {
    onSuccess: ({ data }) => {
      if (data?.url) {
        window.location.assign(data.url);
        return;
      }
      toast.error(t.errorBillingPortal());
    },
    onError: ({ error }) => toast.error(error.serverError?.message ?? t.errorBillingPortal()),
  });

  return (
    <Button
      variant="outline"
      onClick={() => execute({ teamId })}
      // hasSucceeded keeps the button disabled while the browser navigates to Stripe.
      disabled={isExecuting || hasSucceeded}
    >
      <ExternalLink />
      {t.manageBilling()}
    </Button>
  );
}
