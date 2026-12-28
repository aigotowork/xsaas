import { createRoot } from "react-dom/client";
import "@xsaas/ui/index.css";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { splitLocalePrefix } from "@xsaas/i18n/locale-prefix.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { FieldnotesClientApp } from "../src/app.tsx";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Missing Fieldnotes client root");
}
const locale = splitLocalePrefix(window.location.pathname).locale ?? DEFAULT_LOCALE;
createRoot(root).render(<FieldnotesClientApp locale={locale} messages={await loadCatalog(locale)} />);
