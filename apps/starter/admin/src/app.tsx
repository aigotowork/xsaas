"use client";

import { AdminApp } from "@xsaas/saas-admin/app.tsx";
import { CMS_ENABLED } from "@xsaas/app/config/cms.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { starterAdminFeatures } from "./routes";
import { StarterAdminShell } from "./shell";
import "./theme.css";

const STARTER_ADMIN_CAPABILITIES = { cms: CMS_ENABLED };

/**
 * @aiPurpose Render the starter management application from its selected shared features.
 * @aiUsage The standalone dev launcher and browser-only Vinext host boundary both render this exact entry with the URL locale.
 */
export function StarterAdminApp({ locale, standalone }: { locale: Locale; standalone?: boolean }) {
  return <AdminApp locale={locale} standalone={standalone} features={starterAdminFeatures} capabilities={STARTER_ADMIN_CAPABILITIES} shell={StarterAdminShell} />;
}
