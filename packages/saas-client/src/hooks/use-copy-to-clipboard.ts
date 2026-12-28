"use client";
import { clientCommonMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useMessages } from "@xsaas/i18n/client.ts";
import { useState } from "react";
import { toast } from "sonner";

/**
 * One clipboard write with its toast pair and its stuck-on-copied flag, so no caller has to
 * re-roll `navigator.clipboard.writeText` and silently drop the confirmation.
 *
 * `successMessage` names what was copied when the generic "Copied" is not enough; pass it already
 * translated, because the caller owns the namespace the noun lives in.
 */
export function useCopyToClipboard() {
  const tCommon = useMessages(clientCommonMessages);
  const [hasCopied, setHasCopied] = useState(false);

  async function copy(value: string, options?: { successMessage?: string }) {
    try {
      await navigator.clipboard.writeText(value);
      setHasCopied(true);
      toast.success(options?.successMessage ?? tCommon.copied());
    } catch {
      toast.error(tCommon.copyFailed());
    }
  }

  return { copy, hasCopied };
}
