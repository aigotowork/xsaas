/** @aiPurpose Provide administration clipboard feedback through the themed Ant Design application. */
"use client";
import { clientCommonMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useState } from "react";
import { App } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";

/** @aiPurpose Copy values with localized success and failure feedback. @aiUsage Call copy({ value, successMessage? }) inside AdminConsoleProvider. */
export function useAdminCopy() {
  const { message } = App.useApp();
  const t = useMessages(clientCommonMessages);
  const [hasCopied, setHasCopied] = useState(false);

  async function copy({ value, successMessage }: AdminCopyOptions) {
    try {
      await navigator.clipboard.writeText(value);
      setHasCopied(true);
      void message.success(successMessage ?? t.copied());
    } catch {
      void message.error(t.copyFailed());
    }
  }

  return { copy, hasCopied };
}

interface AdminCopyOptions {
  value: string;
  successMessage?: string;
}
