"use client";

import { AdminApp } from "@xsaas/saas-admin/app.tsx";
import { RouterQueryAdapter } from "@xsaas/saas-client/runtime/router-query-adapter.tsx";
import type { MessageTree } from "@xsaas/i18n/message-catalogs.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { exampleAdminFeatures } from "./features.tsx";
import { ExampleAdminShell } from "./shell.tsx";

const capabilities = { cms: false } as const;

/** Native Admin owns bootstrap, live staff admission, router and query lifetime in both entries. */
export function ExampleAdminApp({ locale, messages }: { locale: Locale; messages: MessageTree }) {
  return <AdminApp locale={locale} messages={messages} features={exampleAdminFeatures} capabilities={capabilities} shell={ExampleAdminShell} queryAdapter={RouterQueryAdapter} />;
}

