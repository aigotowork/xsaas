/** @aiPurpose Mount the same product React entry used by standalone Vite without rendering its browser router on the server. */
"use client";

import dynamic from "next/dynamic";
import { AppMountLoading } from "@xsaas/saas-vinext/components/app-mount-loading.tsx";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";

const ProductEntry = dynamic(
  () => import("@xsaas/app/client/src/app.tsx").then((module) => module.StarterClientApp),
  { ssr: false, loading: AppMountLoading },
);

/** @aiPurpose Render the product's shared SPA source. @aiUsage Use after server session admission; only public locale context crosses this boundary. */
export function ProductApp({ locale }: { locale: Locale }) {
  return <ProductEntry locale={locale} />;
}
