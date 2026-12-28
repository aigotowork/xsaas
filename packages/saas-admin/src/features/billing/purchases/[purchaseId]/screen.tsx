import { rethrowAdminAdmission } from "@xsaas/saas-admin/runtime/errors.ts";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminBillingCommerceConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";
const { readCheckoutRecovery, readConsoleFulfillments, readConsolePaymentFacts, readConsolePurchase } = browserActionClient;

/** @aiPurpose Load an authorized purchase with independently paged payment facts and persisted effects. */
import { notFound } from "@xsaas/saas-admin/runtime/errors.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";

import { commerceQuery, commerceReturnTo, commerceSearch } from "@xsaas/saas-server/modules/administration/billing/console/commerce-presentation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { BillingResourceShortcuts } from "../../_components/billing-resource-shortcuts";
import { CommerceReadError } from "../../_components/commerce/common";

import { CheckoutRecoveryBlock } from "../../_components/commerce/checkout-recovery/block";
import type { CheckoutRecoveryLocal } from "@xsaas/saas-server/modules/billing/commerce/recovery/contracts.ts";
import { PurchaseDetail } from "../../_components/commerce/purchase-detail";

/** @aiPurpose Follow a search match through its fixed terms and exact coverage effects. @aiUsage Staff purchase detail; no full renewal history is loaded without paging. */
export async function loadScreen({ params, searchParams, locale: contextLocale, signal, actor }: AdminScreenInput) {
  const actorId = actor.userId;
  const input = params;
  const search = searchParams;
  const query = commerceSearch({ query: search, defaultWindow: false });
  const t = await getMessages({ locale: contextLocale, module: clientAdminBillingCommerceConsoleMessages });
  const pathname = `/admin/billing/purchases/${encodeURIComponent(input.purchaseId)}`;
  const navigation = <Link href={commerceReturnTo(query.returnTo) ?? "/admin/billing/purchases"}>{t.backToResults()}</Link>;
  const page = {
    title: t.purchaseDetail(),
    description: <span className="break-all font-mono text-xs">{input.purchaseId}</span>,
    breadcrumbs: [{ title: t.purchases(), href: "/admin/billing/purchases" }, { title: t.purchaseDetail() }],
    extra: navigation,
  };
  let record: Awaited<ReturnType<typeof readConsolePurchase>>;
  let payments: Awaited<ReturnType<typeof readConsolePaymentFacts>> | undefined;
  let recovery: CheckoutRecoveryLocal | null = null;
  let effects: Awaited<ReturnType<typeof readConsoleFulfillments>> | undefined;
  try {
    const filters = commerceQuery(query);
    record = await readConsolePurchase({ purchaseId: input.purchaseId, scope: filters.scope }, { signal });
    if (record) {
      const scope = { kind: "target" as const, target: record.purchase.target };
      [payments, effects, recovery] = await Promise.all([
        readConsolePaymentFacts({ scope, purchaseId: input.purchaseId, time: filters.time, page: { cursor: query.paymentCursor } }, { signal }),
        readConsoleFulfillments({ scope, sourceId: input.purchaseId, sourceKind: "purchase", paymentFactId: query.paymentFactId, time: filters.time, page: { cursor: query.fulfillmentCursor } }, { signal }),
        readCheckoutRecovery({ purchaseId: input.purchaseId, target: record.purchase.target }, { signal }).catch((error: unknown) => { rethrowAdminAdmission(error); return null; }),
      ]);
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
  if (!record || !payments || !effects) {
    notFound();
  }
  return (
    <AdminPage variant="detail" {...page}>
      <div className="flex min-w-0 flex-col gap-6">
        <BillingResourceShortcuts />
        <PurchaseDetail
          record={record}
          payments={payments}
          effects={effects}
          query={query}
          pathname={pathname}
          recovery={
            <CheckoutRecoveryBlock
              key={JSON.stringify([actorId, input.purchaseId, record.purchase.target])}
              initial={recovery}
              staffUserId={actorId}
              lookup={{ purchaseId: input.purchaseId, target: record.purchase.target }}
            />
          }
        />
      </div>
    </AdminPage>
  );
}
