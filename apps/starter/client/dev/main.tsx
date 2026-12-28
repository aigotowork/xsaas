import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@xsaas/ui/components/feedback/sonner.tsx";
import { resolveRequestLocale } from "@xsaas/i18n/routing/resolve-locale.ts";
import { StarterClientApp } from "../src/app";
import "../src/theme.css";

const mount = document.getElementById("root");
if (!mount) {
  throw new Error("The product client root is missing");
}
const { locale } = resolveRequestLocale({ pathname: window.location.pathname, cookieLocale: null, acceptLanguage: null });
createRoot(mount).render(<StrictMode><ThemeProvider attribute="class" defaultTheme="system" enableSystem scriptProps={{ type: "text/plain" }}>
  <StarterClientApp locale={locale} /><Toaster richColors closeButton position="top-right" expand duration={7000} />
</ThemeProvider></StrictMode>);
