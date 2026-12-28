import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { rethrowAdminAdmission } from "@xsaas/saas-admin/runtime/errors.ts";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";

import { clientAdminBillingCommerceConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";
const { readConsoleAttempts, readConsoleFulfillment } = browserActionClient;

/** @aiPurpose Share one authorized original-fulfillment loader between platform and contextual routes. */

import { notFound } from "@xsaas/saas-admin/runtime/errors.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";

import { commerceQuery, commerceReturnTo, commerceSearch, type CommerceSearchParams } from "@xsaas/saas-server/modules/administration/billing/console/commerce-presentation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { BillingResourceShortcuts } from "../billing-resource-shortcuts";
import { CommerceReadError } from "./common";
import { FulfillmentDetail } from "./fulfillment-detail";

/** @aiPurpose Load exact identity and independently bounded attempts, retaining original search or review context. @aiUsage Platform and workspace fulfillment page entries. */
export async function loadFulfillmentInvestigation({ fulfillmentId, searchParams, pathname, locale, actor, signal }: {
  fulfillmentId: string; searchParams: CommerceSearchParams; pathname: string; locale: import("@xsaas/app/config/i18n/config.ts").Locale; actor: { userId: string }; signal: AbortSignal;
}) {
  const actorId = actor.userId;
  const t = await getMessages({ locale, module: clientAdminBillingCommerceConsoleMessages });
  const query = commerceSearch({ query: searchParams, defaultWindow: false });
  const navigation = <Link href={commerceReturnTo(query.returnTo) ?? "/admin/billing/fulfillments"}>{t.backToResults()}</Link>;
  const page = {
    title: t.fulfillmentDetail(),
    description: <span className="break-all font-mono text-xs">{fulfillmentId}</span>,
    breadcrumbs: [{ title: t.fulfillments(), href: "/admin/billing/fulfillments" }, { title: t.fulfillmentDetail() }],
    extra: navigation,
  };
  let record: Awaited<ReturnType<typeof readConsoleFulfillment>>;
  let attempts: Awaited<ReturnType<typeof readConsoleAttempts>> | undefined;
  try {
    const input = commerceQuery(query);
    record = await readConsoleFulfillment({ fulfillmentId, scope: input.scope }, { signal });
    if (record) {
      attempts = await readConsoleAttempts({ scope: { kind: "target", target: record.target }, fulfillmentId, time: input.time, page: { cursor: query.attemptCursor } }, { signal });
    }
  } catch (error) {
    rethrowAdminAdmission(error);
    return (
      <AdminPage variant="detail" {...page}>
        <div className="flex min-w-0 flex-col gap-6">
          <BillingResourceShortcuts />
          <CommerceReadError kind={(error instanceof z.ZodError) ? "input" : "read"} />
        </div>
      </AdminPage>
    );
  }
  if (!record || !attempts) {
    notFound();
  }
  return (
    <AdminPage variant="detail" {...page}>
      <div className="flex min-w-0 flex-col gap-6">
        <BillingResourceShortcuts />
          <FulfillmentDetail record={record} attempts={attempts} query={query} pathname={pathname} actorId={actorId} initialRequestKey={createRandomId()} />
      </div>
    </AdminPage>
  );
}
