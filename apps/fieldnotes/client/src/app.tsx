"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Route, Routes } from "react-router";
import { ProductApp } from "@xsaas/saas-client/product-app.tsx";
import { ProductSessionGate, ProductSessionRuntime } from "@xsaas/saas-client/runtime/product-session.tsx";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { MessageTree } from "@xsaas/i18n/message-catalogs.ts";
import { SignInScreen, SignUpScreen, VerifyEmailScreen } from "./identity.tsx";
import { NotesWorkspace } from "./notes.tsx";

export function FieldnotesClientApp({ locale, messages, defaultReturn = "/workspace" }: {
  locale: Locale;
  messages: MessageTree;
  defaultReturn?: "/workspace" | "/admin";
}) {
  const [queryClient] = useState(() => new QueryClient());
  return <QueryClientProvider client={queryClient}><ProductApp locale={locale} messages={messages} routerMode="data" ownsPath={ownsPath} routes={<>
    <ProductSessionRuntime />
    <Routes>
      <Route path="/sign-in" element={<SignInScreen defaultReturn={defaultReturn} />} />
      <Route path="/sign-up" element={<SignUpScreen />} />
      <Route path="/verify-email" element={<VerifyEmailScreen />} />
      <Route path="/workspace" element={<ProductSessionGate><NotesWorkspace /></ProductSessionGate>} />
      <Route path="/workspace/:noteId" element={<ProductSessionGate><NotesWorkspace /></ProductSessionGate>} />
    </Routes>
  </>} /></QueryClientProvider>;
}

function ownsPath(pathname: string): boolean {
  return pathname === "/sign-in" || pathname === "/sign-up" || pathname === "/verify-email"
    || pathname === "/workspace" || pathname.startsWith("/workspace/");
}
