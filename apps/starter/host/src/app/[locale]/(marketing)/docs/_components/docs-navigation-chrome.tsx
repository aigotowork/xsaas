/** @aiPurpose Read request-scoped docs navigation behind its local Suspense boundary. */
import "server-only";
import { clientDocsNavigationMessages, clientErrorsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createApplicationDocsReader } from "@xsaas/saas-server/composition/content/index.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { DocsNavigationFrame } from "./docs-navigation-frame";

export { DocsNavigationChromeFallback } from "./docs-navigation-frame";

/** @aiPurpose Supply public navigation and translated labels to the shared docs frame. @aiUsage Render within docs layout Suspense; the reader retains failure and public-projection policy. */
export async function DocsNavigationChrome({ locale }: { locale: Locale }) {
  const [t, tErrors, navigation] = await Promise.all([
    getMessages({ locale, module: clientDocsNavigationMessages }),
    getMessages({ locale, module: clientErrorsMessages }),
    createApplicationDocsReader().readNavigation({ locale }),
  ]);
  return <DocsNavigationFrame navigation={navigation} heading={t.heading()} errorLabel={tErrors.pageErrorTitle()} />;
}
