"use client";

import { useCallback, type ReactNode } from "react";
import { clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import { FormValidationProvider } from "@xsaas/ui/components/forms/form.tsx";

/** @aiPurpose Supply product validation copy to domain-independent form primitives.
 * @aiUsage Mount beneath the app locale/message provider around forms or shared feature roots. */
export function FeatureValidationProvider({ children }: { children: ReactNode }) {
  const t = useMessages(clientValidationMessages);
  const formatMessage = useCallback((message: string) => translateValidationKey(t.format, message) ?? message, [t]);
  return <FormValidationProvider formatMessage={formatMessage}>{children}</FormValidationProvider>;
}
