"use client";

import { AdminApp } from "@xsaas/saas-admin/app.tsx";
import type { AdminFeatureContribution } from "@xsaas/saas-admin/composition/contracts.ts";
import { RouterQueryAdapter } from "@xsaas/saas-client/runtime/router-query-adapter.tsx";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { MessageTree } from "@xsaas/i18n/message-catalogs.ts";

const capabilities = { cms: false } as const;
const features: readonly AdminFeatureContribution[] = [{
  key: "fieldnotes-staff",
  screens: [{ path: "/admin", load: () => import("./staff.tsx") }],
}];

export function FieldnotesAdminApp({ locale, messages }: { locale: Locale; messages: MessageTree }) {
  return <AdminApp locale={locale} messages={messages} features={features} capabilities={capabilities} queryAdapter={RouterQueryAdapter} />;
}
