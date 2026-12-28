/** @aiPurpose Keep the newly issued credential ephemeral until its explicit acknowledgement. */
"use client";
import { clientCommonMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useState, type ReactNode } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";

import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Dialog, DialogContent, DialogTrigger } from "@xsaas/ui/components/overlays/dialog.tsx";
import type { ApiKeySummary } from "@xsaas/saas-server/modules/api-keys/index.ts";

interface KeyDelivery {
  secret: string;
  key: Pick<ApiKeySummary, "name" | "scopes" | "teamId">;
}

/** @aiPurpose Own draft, pending and one-time delivery in one dialog.
 * @aiUsage Report pending before submission and pass the creation response to onCreated; only onDone dismisses a delivered secret.
 */
export function ApiKeyCreationDialog({ triggerLabel, disabled = false, renderForm, renderSecret }: {
  triggerLabel: ReactNode;
  disabled?: boolean;
  renderForm: (params: { onCreated: (delivery: KeyDelivery) => void; onPendingChange: (pending: boolean) => void }) => ReactNode;
  renderSecret: (params: KeyDelivery & { onDone: () => void }) => ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const tCommon = useMessages(clientCommonMessages);
  const [isPending, setIsPending] = useState(false);
  const [delivery, setDelivery] = useState<KeyDelivery | null>(null);

  function close() {
    setDelivery(null);
    setIsOpen(false);
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open, details) => {
      if (isPending || delivery) {
        // Reject dismissal before Base UI starts its internal close/focus lifecycle.
        details.cancel();
        return;
      }
      setIsOpen(open);
    }}>
      <DialogTrigger disabled={disabled} render={<Button className="w-full sm:w-auto" />}>{triggerLabel}</DialogTrigger>
      <DialogContent closeLabel={tCommon.close()} className="left-0 top-0 h-dvh w-full max-w-none translate-x-0 translate-y-0 rounded-none sm:left-1/2 sm:top-1/2 sm:h-auto sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 [&>button]:hidden">
        {isOpen ? (delivery
          ? renderSecret({ ...delivery, onDone: close })
          : renderForm({ onCreated: setDelivery, onPendingChange: setIsPending })) : null}
      </DialogContent>
    </Dialog>
  );
}
