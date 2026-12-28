import { createRoot } from "react-dom/client";
import { splitLocalePrefix } from "@xsaas/i18n/locale-prefix.ts";
import { StarterAdminApp } from "../src/app";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Admin HTML must provide #root.");
}
const { locale } = splitLocalePrefix(window.location.pathname);
createRoot(root).render(<StarterAdminApp locale={locale} standalone />);
