import { createRoot } from "react-dom/client";
import "@xsaas/ui/index.css";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { DEFAULT_LOCALE } from "../../config/i18n/config.ts";
import { ExampleDevelopmentEntry } from "../../client/dev/application-entry.tsx";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Missing example Admin root");
}
const messages = await loadCatalog(DEFAULT_LOCALE);
createRoot(root).render(<ExampleDevelopmentEntry locale={DEFAULT_LOCALE} messages={messages} />);

