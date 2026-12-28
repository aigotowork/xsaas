/** @aiPurpose Keep a localized, accessible status visible while a browser application entry loads. */
"use client";

import { useMessages } from "@xsaas/i18n/client.ts";
import { clientCommonMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { Spinner } from "@xsaas/ui/components/feedback/spinner.tsx";

/** @aiPurpose Show the pending application mount. @aiUsage Use as a dynamic client entry's loading fallback under the root locale provider. */
export function AppMountLoading() {
  const messages = useMessages(clientCommonMessages);
  return (
    <div className="flex min-h-48 items-center justify-center" role="status" aria-label={messages.navigationLoading()}>
      <Spinner />
    </div>
  );
}
