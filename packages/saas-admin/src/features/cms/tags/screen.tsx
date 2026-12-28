import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminCmsMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Read tags and group-wide locale coverage for the administration list. */
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { ENABLED_LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { TagsTable } from "./_components/tags-table";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";

/** @aiPurpose Compose canonical tags and real translation coverage. @aiUsage The server retains authentication and store reads. */
export async function loadScreen({ locale: contextLocale, signal }: AdminScreenInput) {

  const showTranslations = ENABLED_LOCALES.length > 1;
  const [t, tags, coverage] = await Promise.all([
    getMessages({ locale: contextLocale, module: clientAdminCmsMessages }),
    browserActionClient.listCmsTags(undefined, { signal }),
    showTranslations ? browserActionClient.getAdminCmsTagLocaleCoverage(undefined, { signal }) : Promise.resolve(new Map<string, Set<Locale>>()),
  ]);
  return <AdminPage title={t.tags()} description={t.tagsDescription()} variant="list"
    breadcrumbs={[{ title: t.homeTitle(), href: "/admin/cms" }, { title: t.tags() }]}
    extra={<Link href="/admin/cms/tags/new">{t.createTag()}</Link>}>
    <TagsTable tags={tags} coverage={coverage} showTranslations={showTranslations} />
  </AdminPage>;
}
