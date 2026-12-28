import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isEnabledLocale } from "@xsaas/app/config/i18n/config.ts";
import { SITE_NAME } from "@xsaas/app/config/constants.ts";
import "../globals.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: SITE_NAME };

/** @aiPurpose Own Lumen's single localized HTML boundary.
 * @aiUsage Vinext supplies locale params; client and publication preview compose their own browser providers. */
export default async function ExampleLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isEnabledLocale(locale)) {
    notFound();
  }
  return <html lang={locale} suppressHydrationWarning><body>{children}</body></html>;
}

