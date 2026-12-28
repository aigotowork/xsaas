"use client";

import dynamic from "next/dynamic";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { clientExampleMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { MessageTree } from "@xsaas/i18n/message-catalogs.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { Spinner } from "@xsaas/ui/components/feedback/spinner.tsx";

const ProductEntry = dynamic(
  () => import("@xsaas/app/client/src/app.tsx").then((module) => module.ExampleClientApp),
  { ssr: false, loading: MountLoading },
);

/**
 * @aiPurpose Mount the canonical library workspace without server-rendering its browser router.
 * @aiUsage Pass the server-loaded locale and messages; standalone Vite uses the same application export.
 */
export function ExampleClientApp({ locale, messages }: { locale: Locale; messages: MessageTree }) {
  return <AppIntlProvider locale={locale} messages={messages}><ProductEntry locale={locale} messages={messages} /></AppIntlProvider>;
}

function MountLoading() {
  const t = useMessages(clientExampleMessages);
  return <div className="flex min-h-48 items-center justify-center" role="status" aria-label={t.loading()}><Spinner /></div>;
}
