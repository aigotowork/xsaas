import "../globals.css";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { isEnabledLocale } from "@xsaas/app/config/i18n/config.ts";

export const dynamic = "force-dynamic";

export default async function FieldnotesLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isEnabledLocale(locale)) {
    notFound();
  }
  return <html lang={locale} suppressHydrationWarning><body>{children}</body></html>;
}
