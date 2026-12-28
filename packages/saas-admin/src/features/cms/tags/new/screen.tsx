import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminCmsMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Compose the new tag editor using the common administration page contract. */
import { getMessages } from "@xsaas/i18n/translator.ts";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { TagForm } from "../_components/tag-form";

/** @aiPurpose Provide creation context around the real tag form. @aiUsage Authentication stays in the server route. */
export async function loadScreen({ locale: contextLocale }: AdminScreenInput) {

  const t = await getMessages({ locale: contextLocale, module: clientAdminCmsMessages });
  return <AdminPage title={t.createTag()} description={t.createTagDescription()} variant="editor"
    breadcrumbs={[{ title: t.homeTitle(), href: "/admin/cms" }, { title: t.tags(), href: "/admin/cms/tags" }, { title: t.createTag() }]}>
    <div className="max-w-2xl"><TagForm mode="create" /></div>
  </AdminPage>;
}
