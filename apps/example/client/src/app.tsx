"use client";

import { Link, Route, Routes } from "react-router";
import { Toaster } from "sonner";
import { ProductApp } from "@xsaas/saas-client/product-app.tsx";
import { ProductSessionGate, ProductSessionRuntime } from "@xsaas/saas-client/runtime/product-session.tsx";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { clientExampleMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { MessageTree } from "@xsaas/i18n/message-catalogs.ts";
import { WorkspaceLibraryScreen } from "./workspace-library.tsx";
import { SignInScreen, SignOutButton } from "./identity.tsx";

/** @aiPurpose Compose the same library workspace in standalone Vite and the localized Vinext host.
 * @aiUsage Supply selected locale/messages; the shared product shell owns providers and React Router. */
export function ExampleClientApp({ locale, messages }: { locale: Locale; messages: MessageTree }) {
  return <ProductApp locale={locale} messages={messages} routerMode="data" ownsPath={ownsLibraryPath} routes={clientRoutes} />;
}

function ClientRoutes() {
  const t = useMessages(clientExampleMessages);
  return <main className="container mx-auto max-w-3xl space-y-8 p-6"><ProductSessionRuntime /><Toaster /><nav className="flex flex-wrap items-center gap-4"><Link data-client-workspace-link="true" to="/dashboard/reading-list">{t.library()}</Link><a href="/library/preview">{t.preview()}</a><a href="/">{t.home()}</a><SignOutButton /></nav><Routes><Route path="/sign-in" element={<SignInScreen />} /><Route path="/dashboard/*" element={<ProductSessionGate><WorkspaceLibraryScreen /></ProductSessionGate>} /></Routes></main>;
}

function ownsLibraryPath(path: string): boolean {
  return path === "/sign-in" || path === "/dashboard" || path.startsWith("/dashboard/");
}

const clientRoutes = <ClientRoutes />;

