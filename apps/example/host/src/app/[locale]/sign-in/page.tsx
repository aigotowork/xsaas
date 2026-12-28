import { ExampleClientApp } from "../_components/runtime/product-app.tsx";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";

export default async function ExampleSignInPage() {
  return <ExampleClientApp locale={DEFAULT_LOCALE} messages={await loadCatalog(DEFAULT_LOCALE)} />;
}
