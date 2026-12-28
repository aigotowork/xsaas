import { ExampleAdminApp } from "../../_components/runtime/admin-app.tsx";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { redirect } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { requireAdminOrRedirectHome } from "@xsaas/saas-vinext/utils/auth-redirect.ts";

/** The single legacy public address leaves Admin before staff admission. */
export default async function ExampleAdministrationPage({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await params;
  if (path.length === 1 && path[0] === "publications") {
    redirect({ href: "/library/preview", locale: DEFAULT_LOCALE });
  }
  await requireAdminOrRedirectHome();
  return <ExampleAdminApp locale={DEFAULT_LOCALE} messages={await loadCatalog(DEFAULT_LOCALE)} />;
}

