/** @aiPurpose Extend the existing owned Sandbox runner with distinct native cap and actual wall-time expiry populations. */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { expect } from "vitest";
import type { Browser } from "playwright";
import * as staffSdk from "../../clients/admin-sdk/src/index";
import { createPromotionBrowserActor, type PromotionBrowserActor } from "./promotion-workflow-helpers";
import { createSandboxLimitsGroup, cleanupSandboxLimitsGroup, type SandboxLimitsGroup, type SandboxLimitsOwnership } from "./promotion-sandbox-limits-setup";
import { startSandboxLimitsCheckout, refuseFreshSandboxLimitsCheckout, replaySandboxLimitsCheckout, type SandboxLimitsPurchase } from "./promotion-sandbox-limits-checkout";
import { readSandboxLimitsCheckpoint, assertNoSandboxLimitsProviderSession, readSandboxLimitsFinancialJoin, readSandboxLimitsCleanup } from "./promotion-sandbox-limits-evidence";
import { completeSandboxCheckout } from "./promotion-sandbox-checkout";
import { assertOriginalDelivery, createNativeSandboxKey, revokeNativeSandboxKey } from "./promotion-sandbox-referral";
import type { PromotionSandboxFixture } from "./promotion-sandbox-fixture";
import type { BrowserPromotionCampaign } from "./promotion-workflow-helpers";
import type { SandboxResource } from "./promotion-sandbox-helpers";

const WALL_EXPIRY_WAIT_MS = 6 * 60 * 1000;

export async function runSandboxLimitsJourney({ browser, operator, fixture, onPrimary }: {
  browser: Browser; operator: PromotionBrowserActor; fixture: PromotionSandboxFixture;
  onPrimary: (value: SandboxLimitsPrimary) => Promise<void>;
}): Promise<void> {
  if (process.env.PROMOTION_STRIPE_SANDBOX_LIMITS !== "1" || fixture.product.kind !== "one_time"
    || process.env.PROMOTION_STRIPE_SANDBOX_REFERRAL === "1" || process.env.PROMOTION_STRIPE_SANDBOX_RENEWAL === "1") {
    throw new Error("sandbox_limits_exclusive_one_time_runtime_required");
  }
  const record: SandboxLimitsRecord = { schemaVersion: 1, runId: fixture.runId, accountId: fixture.accountId, mode: "test",
    apiVersion: fixture.apiVersion, product: fixture.product, keyName: "sandbox-p4-" + fixture.runId,
    ownership: [], purchases: [], checkpoints: [], nativeCleanup: "pending" };
  await saveRecord(record);
  let staff: staffSdk.Client | undefined;
  const pageErrors: string[] = [];
  operator.page.on("pageerror", (error) => pageErrors.push(error.message));
  let primary: SandboxLimitsPrimary | undefined;
  let primaryError: unknown;
  try {
    const token = await createNativeSandboxKey({ page: operator.page, name: record.keyName, kind: "admin" });
    staff = staffSdk.createApiClient({ baseUrl: new URL(operator.page.url()).origin, token });
    const caps = await createGroup("caps");
    const a = await pay({ group: caps, index: 0 });
    primary = a;
    await checkpoint({ group: caps, parent: 1, children: [1, 0, 0], name: "a_paid_parent_headroom" });
    await refuse({ group: caps, index: 0, name: "fresh_a_child_cap_refused" });
    await checkpoint({ group: caps, parent: 1, children: [1, 0, 0], name: "a_refused_parent_still_ready" });
    const b = await pay({ group: caps, index: 1 });
    await checkpoint({ group: caps, parent: 2, children: [1, 1, 0], name: "b_paid_parent_exhausted" });
    await refuse({ group: caps, index: 2, name: "fresh_unused_c_parent_cap_refused" });
    for (const paid of [a, b]) {
      await replay(paid);
      await saveRecord(record);
    }
    await checkpoint({ group: caps, parent: 2, children: [1, 1, 0], name: "original_a_b_replay_no_redemption" });
    const expiry = await createGroup("expiry");
    const original = await pay({ group: expiry, index: 0 });
    const before = await checkpoint({ group: expiry, parent: 1, children: [1], name: "expiry_original_paid_before_deadline" });
    if (expiry.expiresAt === null || before.observedAt >= expiry.expiresAt) {
      throw new Error("sandbox_limits_original_payment_must_precede_wall_deadline");
    }
    await expect.poll(() => Date.now(), { timeout: WALL_EXPIRY_WAIT_MS }).toBeGreaterThanOrEqual(expiry.expiresAt);
    const expired = await checkpoint({ group: expiry, parent: 1, children: [1], name: "actual_wall_deadline_reached" });
    expect(expired.parent.native.status).toBe("ready");
    expect(expired.children[0].native.status).toBe("disabled");
    expect(expired.children[0].remote.expires_at).toBe(expiry.expiresAt / 1000);
    await refuse({ group: expiry, index: 0, name: "fresh_wall_expired_code_refused" });
    await replay(original);
    await checkpoint({ group: expiry, parent: 1, children: [1], name: "expiry_original_session_replay_no_redemption" });
  } catch (error) {
    primaryError = error;
  } finally {
    const cleanupErrors: unknown[] = [];
    if (staff) {
      for (const ownership of record.ownership) {
        await cleanupSandboxLimitsGroup({ staff, ownership }).catch((error: unknown) => cleanupErrors.push(error));
        try {
          record.checkpoints.push({ cleanup: await readSandboxLimitsCleanup({ fixture, ownership }) });
        } catch (error) {
          cleanupErrors.push(error);
        }
      }
    }
    if (pageErrors.length > 0) {
      cleanupErrors.push(new Error("sandbox_limits_page_errors:" + pageErrors.join("\n")));
    }
    await revokeNativeSandboxKey({ page: operator.page, name: record.keyName, kind: "admin", userId: operator.userId }).catch((error: unknown) => cleanupErrors.push(error));
    record.nativeCleanup = cleanupErrors.length === 0 ? "complete" : "incomplete";
    await saveRecord(record);
    if (primary) {
      await onPrimary({ ...primary, cleanup: record.nativeCleanup });
    }
    if (cleanupErrors.length > 0) {
      throw new AggregateError([...(primaryError ? [primaryError] : []), ...cleanupErrors], "sandbox_limits_primary_or_native_cleanup_failed");
    }
  }
  if (primaryError) {
    throw primaryError;
  }

  function requireStaff() {
    if (!staff) {
      throw new Error("sandbox_limits_native_staff_key_required");
    }
    return staff;
  }

  async function replay(paid: { buyer: PromotionBrowserActor; purchase: SandboxLimitsPurchase; payment: SandboxPaymentObservationWithAssets }) {
    const input = { fixture, purchaseId: paid.purchase.purchaseId, checkoutSessionId: paid.purchase.checkoutSessionId,
      eventId: paid.payment.eventId, workspaceId: paid.buyer.workspaceId };
    const before = await readSandboxLimitsFinancialJoin(input);
    const original = await replaySandboxLimitsCheckout({ buyer: paid.buyer, original: paid.purchase });
    const after = await readSandboxLimitsFinancialJoin(input);
    expect(after.sources).toEqual(before.sources);
    expect(after.snapshots).toEqual(before.snapshots);
    expect(after.event).toMatchObject({ id: before.event.id, type: before.event.type,
      data: { object: { id: paid.purchase.checkoutSessionId } } });
    record.checkpoints.push({ original, joined: after });
    await saveRecord(record);
  }

  async function createGroup(group: "caps" | "expiry") {
    return createSandboxLimitsGroup({ staff: requireStaff(), fixture, group, onOwned: async (ownership) => {
      if (!record.ownership.includes(ownership)) {
        record.ownership.push(ownership);
      }
      await saveRecord(record);
    } });
  }

  async function pay({ group, index }: { group: SandboxLimitsGroup; index: number }) {
    const buyer = await createPromotionBrowserActor({ browser });
    buyer.page.on("pageerror", (error) => pageErrors.push(error.message));
    const purchase = await startSandboxLimitsCheckout({ buyer, fixture, code: group.codes[index], onCreated: async (value) => {
      record.purchases.push({ purchase: value, buyer: { userId: buyer.userId, workspaceId: buyer.workspaceId } });
      await saveRecord(record);
      if (group.group === "caps" && index === 0) {
        await onPrimary({ campaign: group.campaign, resources: [group.coupon, group.codes[0]], purchase: value });
      }
    } });
    const payment = await completeSandboxCheckout({ page: buyer.page, email: buyer.email, fixture, purchaseId: purchase.purchaseId,
      checkoutSessionId: purchase.checkoutSessionId, workspaceId: buyer.workspaceId, coupon: group.coupon, code: group.codes[index],
      expectedDiscountMinor: purchase.discount.expectedDiscountMinor, onSubmitted: () => saveRecord(record),
      onObserved: async (observed) => { record.checkpoints.push({ payment: observed }); await saveRecord(record); } });
    expect(payment.quoteComparison.matches).toBe(true);
    const delivery = await assertOriginalDelivery({ fixture, eventId: payment.eventId });
    const joined = await readSandboxLimitsFinancialJoin({ fixture, purchaseId: purchase.purchaseId,
      checkoutSessionId: purchase.checkoutSessionId, eventId: payment.eventId, workspaceId: buyer.workspaceId });
    record.checkpoints.push({ payment, delivery, joined, group: group.group, codeIndex: index });
    await saveRecord(record);
    const value = { campaign: group.campaign, resources: [group.coupon, group.codes[index]], purchase, payment, buyer };
    if (group.group === "caps" && index === 0) {
      await onPrimary(value);
    }
    return value;
  }

  async function checkpoint({ group, parent, children, name }: { group: SandboxLimitsGroup; parent: number; children: number[]; name: string }) {
    const state = await readSandboxLimitsCheckpoint({ staff: requireStaff(), fixture, group, expected: { parent, children } });
    record.checkpoints.push({ name, ...state });
    await saveRecord(record);
    return state;
  }

  async function refuse({ group, index, name }: { group: SandboxLimitsGroup; index: number; name: string }) {
    const buyer = await createPromotionBrowserActor({ browser });
    buyer.page.on("pageerror", (error) => pageErrors.push(error.message));
    const native = await refuseFreshSandboxLimitsCheckout({ buyer, fixture, code: group.codes[index] });
    const provider = await assertNoSandboxLimitsProviderSession({ fixture, workspaceId: buyer.workspaceId });
    record.checkpoints.push({ name, native, provider });
    await saveRecord(record);
  }
}

async function saveRecord(record: SandboxLimitsRecord) {
  const path = process.env.PROMOTION_STRIPE_SANDBOX_BROWSER_RECEIPT;
  if (!path) {
    throw new Error("sandbox_limits_owned_receipt_path_required");
  }
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path + ".limits.json", JSON.stringify(record, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
}

type SandboxPaymentObservationWithAssets = Awaited<ReturnType<typeof completeSandboxCheckout>>;

interface SandboxLimitsPrimary {
  campaign: BrowserPromotionCampaign; resources: SandboxResource[]; purchase: SandboxLimitsPurchase; payment?: Awaited<ReturnType<typeof completeSandboxCheckout>>; cleanup?: "complete" | "incomplete";
}
interface SandboxLimitsRecord {
  schemaVersion: 1; runId: string; accountId: string; mode: "test"; apiVersion: string;
  product: PromotionSandboxFixture["product"]; keyName: string; ownership: SandboxLimitsOwnership[];
  purchases: Array<{ purchase: SandboxLimitsPurchase; buyer: { userId: string; workspaceId: string } }>;
  checkpoints: unknown[]; nativeCleanup: "pending" | "complete" | "incomplete";
}
