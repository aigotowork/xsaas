import { PublicationPreview } from "../../_components/runtime/publication-preview.tsx";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";

export default async function LibraryPreviewPage() {
  return <PublicationPreview locale={DEFAULT_LOCALE} messages={await loadCatalog(DEFAULT_LOCALE)} />;
}
