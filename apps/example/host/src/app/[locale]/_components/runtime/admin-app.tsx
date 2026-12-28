"use client";

import dynamic from "next/dynamic";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { clientExampleMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { MessageTree } from "@xsaas/i18n/message-catalogs.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { Spinner } from "@xsaas/ui/components/feedback/spinner.tsx";

const AdminEntry = dynamic(
  () => import("@xsaas/app/admin/src/app.tsx").then((module) => module.ExampleAdminApp),
  { ssr: false, loading: MountLoading },
);

/**
 * @aiPurpose Mount the canonical staff Admin without server-rendering its browser router.
 * @aiUsage Host staff admission precedes this boundary; every operation checks live authority again.
 */
export function ExampleAdminApp({ locale, messages }: { locale: Locale; messages: MessageTree }) {
  return <AppIntlProvider locale={locale} messages={messages}><AdminEntry locale={locale} messages={messages} /></AppIntlProvider>;
}

function MountLoading() {
  const t = useMessages(clientExampleMessages);
  return <div className="flex min-h-48 items-center justify-center" role="status" aria-label={t.loading()}><Spinner /></div>;
}
