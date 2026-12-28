import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientPromotionAdminMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Enter the live-authorized Promotion operations workspace. */
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { PromotionWorkspace } from "./_components/workspace";

/** @aiPurpose Load the first campaign page and expose scoped operations. @aiUsage Platform administration; each subsequent action independently rechecks staff authorization. */
export async function loadScreen({ locale: contextLocale, signal, actor }: AdminScreenInput) {
  const session = actor;
  const [campaigns, t] = await Promise.all([
    browserActionClient.listPromotionCampaigns({ page: { limit: 25 } }, { signal }),
    getMessages({ locale: contextLocale, module: clientPromotionAdminMessages }),
  ]);
  return <AdminPage title={t.title()} description={t.intro()} variant="workbench">
    <PromotionWorkspace campaigns={campaigns} staffUserId={session.userId} />
  </AdminPage>;
}
