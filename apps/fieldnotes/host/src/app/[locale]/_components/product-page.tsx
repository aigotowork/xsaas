import { notFound } from "next/navigation";
import { isEnabledLocale } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { FieldnotesProductMount } from "./mount.tsx";

export default async function FieldnotesProductPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isEnabledLocale(locale)) {
    notFound();
  }
  return <FieldnotesProductMount locale={locale} messages={await loadCatalog(locale)} />;
}
