/** @aiPurpose Own the indivisible purchase/admission link graph and zero-row rollback guards. */
import "server-only";
import { and, eq, isNull, or, sql, type SQLWrapper } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { billingPurchaseTable as purchases, billingCommerceRequestTable as requests } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { promotionCheckoutAdmissionTable as admissions } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import type { CheckoutDiscountAdmission } from "@xsaas/saas-server/modules/promotion/discounts/checkout/contracts.ts";
import type { CheckoutLink, PurchaseSnapshot } from "@xsaas/saas-server/modules/billing/model/index.ts";
import { targetFields } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { toBillingPurchase as toPurchase, purchaseColumns } from "./purchase";
type CheckoutLinkDatabase = DrizzleD1Database;
type CheckoutPurchaseRow = typeof purchases.$inferSelect;
export function buildCheckoutLinkWrites({ db, snapshot, admission, link, now }: {
  db: DrizzleD1Database; snapshot: PurchaseSnapshot; admission: CheckoutDiscountAdmission | null; link: CheckoutLink; now: number;
}) {
  const purchase = purchaseColumns(snapshot);
  const keeps = ({ column, value }: { column: SQLWrapper; value: string | null }) => sql`(${column} IS NULL OR ${value} IS NULL OR ${column} = ${value})`;
  const update = db.update(purchases).set({
    checkoutSessionId: link.sessionId, checkoutUrl: link.url,
    customerId: sql`coalesce(${purchases.customerId}, ${link.customerId})`,
    subscriptionId: sql`coalesce(${purchases.subscriptionId}, ${link.subscriptionId})`,
    subscriptionItemId: sql`coalesce(${purchases.subscriptionItemId}, ${link.subscriptionItemId})`,
    updatedAt: sql`CASE WHEN ${purchases.checkoutSessionId} IS NULL THEN ${now} ELSE ${purchases.updatedAt} END`,
  }).where(and(eq(purchases.id, purchase.id), eq(purchases.scopeKey, purchase.scopeKey),
    eq(purchases.workspaceId, purchase.workspaceId), sql`${purchases.resourceKind} IS ${purchase.resourceKind}`,
    sql`${purchases.resourceId} IS ${purchase.resourceId}`, eq(purchases.actorId, purchase.actorId), eq(purchases.requestKey, purchase.requestKey), eq(purchases.requestPayload, purchase.requestPayload),
    eq(purchases.provider, purchase.provider), eq(purchases.accountId, purchase.accountId), eq(purchases.providerMode, purchase.providerMode),
    eq(purchases.productId, purchase.productId), eq(purchases.productRevision, purchase.productRevision), eq(purchases.quantity, purchase.quantity),
    sql`${purchases.bindingSnapshot} IS ${JSON.stringify(purchase.bindingSnapshot)}`,
    sql`${purchases.discountSnapshot} IS ${purchase.discountSnapshot ? JSON.stringify(purchase.discountSnapshot) : null}`,
    or(isNull(purchases.checkoutSessionId), eq(purchases.checkoutSessionId, link.sessionId)),
    keeps({ column: purchases.customerId, value: link.customerId }), keeps({ column: purchases.subscriptionId, value: link.subscriptionId }), keeps({ column: purchases.subscriptionItemId, value: link.subscriptionItemId }),
    admission ? undefined : sql`NOT EXISTS (SELECT 1 FROM promotion_checkout_admission WHERE "scopeKey" = ${purchase.scopeKey}
      AND "requestKey" = ${`native:${purchase.requestKey}`})`,
  )).toSQL();
  const writes = [update, linkMatchGuard({ db, purchase, now })];
  if (admission) {
    writes.push(db.update(admissions).set({ providerObjectId: link.sessionId }).where(and(
      eq(admissions.admissionId, admission.admissionId), eq(admissions.scopeKey, purchase.scopeKey), eq(admissions.requestKey, admission.requestKey),
      eq(admissions.requestPayload, admission.requestPayload),
      sql`${admissions.snapshot} IS ${admission.snapshot ? JSON.stringify(admission.snapshot) : null}`,
      sql`${admissions.checkoutContext} IS ${admission.checkoutContext ? JSON.stringify(admission.checkoutContext) : null}`,
      or(isNull(admissions.providerObjectId), eq(admissions.providerObjectId, link.sessionId)),
    )).toSQL(), linkMatchGuard({ db, purchase, now }));
  }
  return writes;
}

function linkMatchGuard({ db, purchase, now }: { db: CheckoutLinkDatabase; purchase: CheckoutPurchaseRow; now: number }) {
  // A missed required write attempts a NOT NULL violation, rolling back the entire D1 batch.
  const statement = db.insert(requests).values({
    ...targetFields(toPurchase(purchase).target), requestKey: "checkout-link-guard",
    parameters: sql`NULL`, createdAt: now
  }).toSQL();
  const start = statement.sql.indexOf(" values (");
  if (start < 0 || !statement.sql.endsWith(")")) {
    throw new Error("checkout_link_guard_insert_shape");
  }
  return { ...statement, sql: `${statement.sql.slice(0, start)} SELECT ${statement.sql.slice(start + " values (".length, -1)} WHERE changes() != 1` };
}
