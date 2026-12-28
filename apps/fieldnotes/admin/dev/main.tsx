import { createRoot } from "react-dom/client";
import "@xsaas/ui/index.css";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { splitLocalePrefix } from "@xsaas/i18n/locale-prefix.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { FieldnotesClientApp } from "../../client/src/app.tsx";
import { FieldnotesAdminApp } from "../src/app.tsx";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Missing Fieldnotes Admin root");
}
const selected = splitLocalePrefix(window.location.pathname);
const locale = selected.locale ?? DEFAULT_LOCALE;
const messages = await loadCatalog(locale);
createRoot(root).render(selected.pathname === "/sign-in" || selected.pathname === "/sign-up" || selected.pathname === "/verify-email"
  ? <FieldnotesClientApp locale={locale} messages={messages} defaultReturn="/admin" />
  : <FieldnotesAdminApp locale={locale} messages={messages} />);
