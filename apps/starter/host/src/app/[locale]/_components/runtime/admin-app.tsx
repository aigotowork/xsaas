/** @aiPurpose Mount the same admin React entry used by standalone Vite after host admission. */
"use client";

import dynamic from "next/dynamic";
import { AppMountLoading } from "@xsaas/saas-vinext/components/app-mount-loading.tsx";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";

const AdminEntry = dynamic(
  () => import("@xsaas/app/admin/src/app.tsx").then((module) => module.StarterAdminApp),
  { ssr: false, loading: AppMountLoading },
);

/** @aiPurpose Render the application's shared management SPA. @aiUsage Use after a live-admin guard; business state and providers belong to the SPA. */
export function AdminApp({ locale }: { locale: Locale }) {
  return <AdminEntry locale={locale} />;
}
