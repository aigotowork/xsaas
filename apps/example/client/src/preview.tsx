"use client";

import { ProductApp } from "@xsaas/saas-client/product-app.tsx";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { MessageTree } from "@xsaas/i18n/message-catalogs.ts";
import { LibraryScreen } from "./library.tsx";

export function ExamplePublicationPreview({ locale, messages }: { locale: Locale; messages: MessageTree }) {
  return <ProductApp locale={locale} messages={messages} ownsPath={(path) => path === "/library/preview"} routes={<main className="container mx-auto max-w-3xl p-6"><LibraryScreen /></main>} />;
}
