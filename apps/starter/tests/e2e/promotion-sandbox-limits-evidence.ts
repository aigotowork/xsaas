/** @aiPurpose Compare P4 original native resource operations with independent authenticated Stripe reads. */
import { expect } from "vitest";
import type Stripe from "stripe";
import * as staffSdk from "../../clients/admin-sdk/src/index";
import type { DiscountResource } from "@xsaas/saas-server/modules/promotion/discounts/resources/contracts.ts";
import { discountResourceMatches, isDiscountResourceSnapshotUsable } from "@xsaas/saas-server/modules/promotion/discounts/resources/policy.ts";
import { createStripeSandboxClient } from "@xsaas/tooling/promotion/stripe-sandbox/manifest.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import type { SandboxLimitsGroup, SandboxLimitsOwnership } from "./promotion-sandbox-limits-setup";
import type { PromotionSandboxFixture } from "./promotion-sandbox-fixture";

export async function readSandboxLimitsCheckpoint({ staff, fixture, group, expected }: {
  staff: staffSdk.Client; fixture: PromotionSandboxFixture; group: SandboxLimitsGroup;
  expected: { parent: number; children: number[] };
}) {
  const stripe = createStripeSandboxClient({ expectedAccountId: fixture.accountId });
  const [account, balance] = await Promise.all([stripe.accounts.retrieve(null), stripe.balance.retrieve()]);
  expect(account.id).toBe(fixture.accountId);
  expect(balance.livemode).toBe(false);
  const coupon = await stripe.coupons.retrieve(group.coupon.providerObjectId!, { expand: ["applies_to", "currency_options"] });
  const children = [];
  for (const [index, resource] of group.codes.entries()) {
    const result = (await staffSdk.adminSyncPromotionResource({ client: staff, path: { operationId: resource.operationId }, throwOnError: true })).data;
    expect(result.ok).toBe(true);
    const native = await readResource(resource.operationId);
    const remote = await stripe.promotionCodes.retrieve(resource.providerObjectId!);
    assertCode({ native, remote, couponId: coupon.id, fixture, expectedCount: expected.children[index] });
    children.push({ native, remote });
  }
  const sync = (await staffSdk.adminSyncPromotionResource({ client: staff, path: { operationId: group.coupon.operationId }, throwOnError: true })).data;
  expect(sync.ok).toBe(true);
  const parent = await readResource(group.coupon.operationId);
  assertCoupon({ native: parent, remote: coupon, fixture, expectedCount: expected.parent });
  expect(children).toHaveLength(expected.children.length);
  const observedAt = Date.now();
  if (!parent.providerSnapshot) {
    throw new Error("sandbox_limits_parent_snapshot_required");
  }
  const parentUsable = isDiscountResourceSnapshotUsable({ snapshot: parent.providerSnapshot, now: observedAt });
  expect(parent.status).toBe(parentUsable ? "ready" : "disabled");
  for (const child of children) {
    if (!child.native.providerSnapshot) {
      throw new Error("sandbox_limits_child_snapshot_required");
    }
    const usable = parentUsable && isDiscountResourceSnapshotUsable({ snapshot: child.native.providerSnapshot, now: observedAt });
    expect(child.native.status).toBe(usable ? "ready" : "disabled");
  }
  return { observedAt, campaign: group.campaign, parent: { native: parent, remote: coupon }, children };
}

/** @aiPurpose Record the provider Session evidence available for a fresh refusal.
 * @aiUsage No native Customer means no provider query; only a completed owned-Customer list proves emptiness. */
export async function assertNoSandboxLimitsProviderSession({ fixture, workspaceId }: { fixture: PromotionSandboxFixture; workspaceId: string }) {
  const customerId = await queryLocalD1({ sql: "SELECT stripeCustomerId FROM team WHERE id=" + sqlStringLiteral(workspaceId) });
  if (!customerId) {
    return { workspaceId, customerId: null, sessionIds: [], providerRead: "not_performed_no_native_customer" };
  }
  const stripe = createStripeSandboxClient({ expectedAccountId: fixture.accountId });
  const customer = await stripe.customers.retrieve(customerId);
  expect(customer).toMatchObject({ id: customerId, livemode: false, metadata: { teamId: workspaceId } });
  const sessions = await stripe.checkout.sessions.list({ customer: customerId, limit: 1 });
  expect(sessions.has_more).toBe(false);
  expect(sessions.data).toEqual([]);
  return { workspaceId, customerId, sessionIds: [], providerRead: "completed_owned_customer_session_list" };
}

function assertCoupon({ native, remote, fixture, expectedCount, desiredState = "enabled" }: {
  native: DiscountResource; remote: Stripe.Coupon; fixture: PromotionSandboxFixture; expectedCount: number; desiredState?: "enabled" | "disabled";
}) {
  const terms = native.specification.terms;
  expect(terms.kind).toBe("coupon");
  if (terms.kind !== "coupon" || terms.discount.kind !== "percent") {
    throw new Error("sandbox_limits_percent_coupon_required");
  }
  assertNative({ native, fixture, expectedCount, desiredState });
  expect(remote).toMatchObject({ id: native.providerObjectId, livemode: false, percent_off: terms.discount.basisPoints / 100,
    amount_off: null, duration: terms.duration.kind, duration_in_months: null,
    max_redemptions: terms.maxRedemptions, redeem_by: terms.redeemBy === null ? null : terms.redeemBy / 1000,
    times_redeemed: expectedCount, valid: native.providerSnapshot?.active,
    metadata: { promotion_operation_id: native.operationId, promotion_revision_id: native.revisionId } });
  expect(remote.applies_to?.products).toEqual(terms.productIds);
  expect(Object.keys(remote.currency_options ?? {})).toEqual([]);
}

function assertCode({ native, remote, couponId, fixture, expectedCount, desiredState = "enabled" }: {
  native: DiscountResource; remote: Stripe.PromotionCode; couponId: string; fixture: PromotionSandboxFixture; expectedCount: number; desiredState?: "enabled" | "disabled";
}) {
  const terms = native.specification.terms;
  if (terms.kind !== "promotion_code") {
    throw new Error("sandbox_limits_promotion_code_required");
  }
  assertNative({ native, fixture, expectedCount, desiredState });
  expect(remote).toMatchObject({ id: native.providerObjectId, livemode: false, code: terms.code, active: native.providerSnapshot?.active,
    customer: null, customer_account: null, max_redemptions: terms.maxRedemptions,
    expires_at: terms.expiresAt === null ? null : terms.expiresAt / 1000, times_redeemed: expectedCount,
    promotion: { type: "coupon" }, metadata: { promotion_operation_id: native.operationId, promotion_revision_id: native.revisionId } });
  const parentId = typeof remote.promotion.coupon === "string" ? remote.promotion.coupon : remote.promotion.coupon?.id;
  expect(parentId).toBe(couponId);
  expect(native.specification.couponId).toBe(couponId);
  expect(remote.restrictions.first_time_transaction).toBe(false);
  expect(remote.restrictions.minimum_amount ?? null).toBeNull();
  expect(remote.restrictions.minimum_amount_currency ?? null).toBeNull();
  expect(Object.keys(remote.restrictions.currency_options ?? {})).toEqual([]);
}

function assertNative({ native, fixture, expectedCount, desiredState }: { native: DiscountResource; fixture: PromotionSandboxFixture; expectedCount: number; desiredState: "enabled" | "disabled" }) {
  expect(native).toMatchObject({ accountId: fixture.accountId, mode: "test", desiredState,
    providerSnapshot: { timesRedeemed: expectedCount } });
  if (!native.providerSnapshot) {
    throw new Error("sandbox_limits_native_provider_snapshot_required");
  }
  expect(discountResourceMatches({ resource: native, snapshot: native.providerSnapshot })).toBe(true);
}

async function readResource(operationId: string): Promise<DiscountResource> {
  return JSON.parse(await queryLocalD1({ sql: `SELECT json_object('operationId',operationId,'accountId',accountId,'mode',mode,
    'requestKey',requestKey,'revisionId',revisionId,'kind',kind,'specification',json(specification),
    'providerIdempotencyKey',providerIdempotencyKey,'providerObjectId',providerObjectId,'couponResourceId',couponResourceId,
    'desiredState',desiredState,'status',status,'providerSnapshot',json(providerSnapshot),'lastError',lastError,
    'leaseToken',leaseToken,'leaseUntil',leaseUntil,'firstAttemptAt',firstAttemptAt,'createdAt',createdAt,
    'updatedAt',updatedAt,'verifiedAt',verifiedAt,'version',version) FROM promotion_discount_resource
    WHERE operationId=${sqlStringLiteral(operationId)}` }));
}

export async function readSandboxLimitsFinancialJoin({ fixture, purchaseId, checkoutSessionId, eventId, workspaceId }: {
  fixture: PromotionSandboxFixture; purchaseId: string; checkoutSessionId: string; eventId: string; workspaceId: string;
}) {
  const stripe = createStripeSandboxClient({ expectedAccountId: fixture.accountId });
  const event = await stripe.events.retrieve(eventId);
  expect(event).toMatchObject({ id: eventId, type: "checkout.session.completed", livemode: false,
    data: { object: { id: checkoutSessionId, object: "checkout.session", client_reference_id: purchaseId, payment_status: "paid" } } });
  const sourceRows = await queryLocalD1({ sql: `SELECT json_group_array(json_object('sourceRecordId',s.sourceRecordId,
    'sourceId',s.sourceId,'sourceKind',s.sourceKind,'grantId',g.grantId,'bucketId',b.bucketId,'workspaceId',b.workspaceId,
    'available',b.available,'held',b.held,'consumed',b.consumed,'expired',b.expired,'reversed',b.reversed,
    'ledger',(SELECT json_group_array(json_object('entryId',l.entryId,'eventId',l.eventId,'operationId',l.operationId,
      'availableDelta',l.availableDelta,'heldDelta',l.heldDelta,'consumedDelta',l.consumedDelta,
      'expiredDelta',l.expiredDelta,'reversedDelta',l.reversedDelta)) FROM billing_ledger l WHERE l.bucketId=b.bucketId),
    'ledgerAvailable',(SELECT SUM(availableDelta) FROM billing_ledger WHERE bucketId=b.bucketId),
    'ledgerHeld',(SELECT SUM(heldDelta) FROM billing_ledger WHERE bucketId=b.bucketId),
    'ledgerConsumed',(SELECT SUM(consumedDelta) FROM billing_ledger WHERE bucketId=b.bucketId),
    'ledgerExpired',(SELECT SUM(expiredDelta) FROM billing_ledger WHERE bucketId=b.bucketId),
    'ledgerReversed',(SELECT SUM(reversedDelta) FROM billing_ledger WHERE bucketId=b.bucketId),
    'unlinked',(SELECT COUNT(*) FROM billing_ledger l LEFT JOIN billing_event e ON e.eventId=l.eventId
      WHERE l.bucketId=b.bucketId AND (e.eventId IS NULL OR e.workspaceId<>b.workspaceId))))
    FROM billing_source s JOIN billing_grant g ON g.sourceRecordId=s.sourceRecordId JOIN billing_bucket b ON b.grantId=g.grantId
    WHERE s.sourceKind='purchase' AND s.sourceId=${sqlStringLiteral(purchaseId)}` });
  const sources: Array<{ workspaceId: string; available: number; held: number; consumed: number; expired: number; reversed: number;
    ledgerAvailable: number; ledgerHeld: number; ledgerConsumed: number; ledgerExpired: number; ledgerReversed: number; unlinked: number }> = JSON.parse(sourceRows);
  expect(sources).toHaveLength(1);
  for (const source of sources) {
    expect(source).toMatchObject({ workspaceId, unlinked: 0 });
    expect([source.available, source.held, source.consumed, source.expired, source.reversed])
      .toEqual([source.ledgerAvailable, source.ledgerHeld, source.ledgerConsumed, source.ledgerExpired, source.ledgerReversed]);
  }
  const nativeSnapshots = await queryLocalD1({ sql: `SELECT json_group_array(json(snapshot)) FROM commerce_payment_snapshot
    WHERE eventId=${sqlStringLiteral(eventId)} AND json_extract(snapshot,'$.purchaseId')=${sqlStringLiteral(purchaseId)}
    AND json_extract(snapshot,'$.checkoutSessionId')=${sqlStringLiteral(checkoutSessionId)}` });
  expect(JSON.parse(nativeSnapshots).length).toBeGreaterThan(0);
  return { event, sources: JSON.parse(sourceRows), snapshots: JSON.parse(nativeSnapshots) };
}


export async function readSandboxLimitsCleanup({ fixture, ownership }: { fixture: PromotionSandboxFixture; ownership: SandboxLimitsOwnership }) {
  const stripe = createStripeSandboxClient({ expectedAccountId: fixture.accountId });
  const result = [];
  for (const resource of ownership.resources) {
    const native = await readResource(resource.operationId);
    expect(native).toMatchObject({ desiredState: "disabled", status: "disabled", operationId: resource.operationId,
      providerObjectId: resource.providerObjectId, providerIdempotencyKey: resource.providerIdempotencyKey });
    if (!native.providerObjectId) {
      result.push({ native, remote: null, outcome: "never_created" });
      continue;
    }
    const expectedCount = native.providerSnapshot?.timesRedeemed;
    if (expectedCount === undefined) {
      throw new Error("sandbox_limits_cleanup_original_snapshot_required");
    }
    if (native.kind === "coupon") {
      let remote: Stripe.Coupon;
      try {
        remote = await stripe.coupons.retrieve(native.providerObjectId, { expand: ["applies_to", "currency_options"] });
      } catch (error) {
        if (error instanceof Error && "code" in error && error.code === "resource_missing") {
          result.push({ native, remote: null, outcome: "coupon_missing" });
          continue;
        }
        throw error;
      }
      assertCoupon({ native, remote, fixture, expectedCount, desiredState: "disabled" });
      expect(remote.valid).toBe(false);
      result.push({ native, remote, outcome: "invalid_coupon_retained" });
    } else {
      const remote = await stripe.promotionCodes.retrieve(native.providerObjectId);
      if (!native.specification.couponId) {
        throw new Error("sandbox_limits_cleanup_original_parent_required");
      }
      assertCode({ native, remote, couponId: native.specification.couponId, fixture, expectedCount, desiredState: "disabled" });
      expect(remote.active).toBe(false);
      result.push({ native, remote, outcome: "inactive_code_retained" });
    }
  }
  return { campaign: ownership.campaign, resources: result, observedAt: Date.now() };
}
