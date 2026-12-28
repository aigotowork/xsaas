/// <reference types="@cloudflare/vitest-plugin/types" />
import { createBillingAdminAccess } from "@xsaas/saas-server/modules/billing/adapters/admin-access.ts";
import { createApplicationAdminIdentity } from "@xsaas/saas-server/composition/identity/admin-identity.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { AdminBillingDependencies } from "@xsaas/saas-server/modules/administration/billing/ports.ts";
import { createTestAdminBillingDependencies } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
/** @aiPurpose Real-D1 SOURCE: staff adapter over actual unknown native submission and controlled provider proof. */
import { env } from "cloudflare:workers";
import { and, eq } from "drizzle-orm";
import { beforeEach, expect, test, vi } from "vitest";
import type { CheckoutRecoveryRuntime } from "@xsaas/saas-server/modules/billing/commerce/recovery/contracts.ts";
import type { BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";

const state = vi.hoisted(() => ({ runtime: undefined as CheckoutRecoveryRuntime | undefined, staffId: "", target: undefined as BillingTarget | undefined, removed: false }));
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { userTable } from "@xsaas/app/db/schema.ts";
import { billingPurchaseTable as purchases, billingPaymentFactTable as facts, billingCommerceRequestTable as requests, billingEventTable as events, billingSourceTable as sources, billingGrantTable as grants, billingLedgerTable as ledger, billingFulfillmentTable as fulfillments } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { promotionCheckoutAdmissionTable as admissions, commercePaymentSnapshotTable as snapshots } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { canonical, targetKey } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { readAdminCheckoutRecovery, inspectAdminCheckoutRecovery, recoverAdminCheckoutLink } from "@xsaas/saas-server/modules/administration/billing/checkout-recovery/service.ts";
import { createUnknownCheckoutFixture } from "@xsaas/app/tests/fixtures/checkout-operations.ts";

beforeEach(() => { state.removed = false; });

async function fixture() {
  const f = await createUnknownCheckoutFixture({ database: env.D1_DB });
  const [staff] = await getDB().insert(userTable).values({ email: `checkout-recovery-${crypto.randomUUID()}@example.invalid`, role: "admin", emailVerified: true, emailVerifiedAt: new Date() }).returning();
  state.staffId = staff.id;
  state.runtime = f.runtime;
  state.target = f.lookup.target;
  return { ...f, staffId: staff.id };
}

test("D1 staff explicitly inspects actual startCheckout lost reply and links the original pair once without payment/assets", async () => {
  const f = await fixture();
  expect(f.createCalls()).toBe(1);
  expect(f.row.checkoutSessionId).toBeNull();
  expect(f.admission.providerObjectId).toBeNull();
  expect(await readAdminCheckoutRecovery({ dependencies, input: f.lookup })).toMatchObject({ link: "unlinked", paymentFacts: { phase: "no_facts" } });
  expect(f.calls).toEqual([]);
  expect(await inspectAdminCheckoutRecovery({ dependencies, input: f.lookup })).toMatchObject({ resolution: "verified_original", sessionId: f.checkout.sessionId });
  const receipt = await recoverAdminCheckoutLink({ dependencies, input: f.command });
  expect(receipt).toMatchObject({ sessionId: f.checkout.sessionId, replayed: false });
  await assertEvidence({ f, linked: true });
  expect(f.createCalls()).toBe(1);
});

test("D1 discard committed reply then replay the exact original staff command offline; same-key changes conflict", async () => {
  const f = await fixture();
  await recoverAdminCheckoutLink({ dependencies, input: f.command });
  f.calls.length = 0;
  f.recoveryProvider.retrieveSession = async () => { throw new Error("offline_after_commit"); };
  const replay = await recoverAdminCheckoutLink({ dependencies, input: f.command });
  expect(replay).toMatchObject({ replayed: true, requestKey: f.command.requestKey, sessionId: f.command.sessionId });
  expect(f.calls).toEqual([]);
  for (const change of [{ reason: "Changed reason" }, { sessionId: "cs_elsewhere" }, { target: { workspaceId: f.lookup.target.workspaceId } }]) {
    await expect(recoverAdminCheckoutLink({ dependencies, input: { ...f.command, ...change } })).rejects.toMatchObject({ code: "billing_request_conflict" });
  }
  await assertEvidence({ f, linked: true });
});

test("D1 live demotion rejects local read, inspection and original receipt replay before provider", async () => {
  const f = await fixture();
  await recoverAdminCheckoutLink({ dependencies, input: f.command });
  await getDB().update(userTable).set({ role: "user" }).where(eq(userTable.id, f.staffId));
  f.calls.length = 0;
  await expect(readAdminCheckoutRecovery({ dependencies, input: f.lookup })).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(inspectAdminCheckoutRecovery({ dependencies, input: f.lookup })).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(recoverAdminCheckoutLink({ dependencies, input: f.command })).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(f.calls).toEqual([]);
  await assertEvidence({ f, linked: true });
});

test("D1 removed/foreign resource rejects before native reads; a broader authorized target cannot recover the scoped purchase", async () => {
  const f = await fixture();
  const foreign = { workspaceId: f.lookup.target.workspaceId, resource: { kind: "project", id: "foreign" } };
  await expect(inspectAdminCheckoutRecovery({ dependencies, input: { ...f.lookup, target: foreign } })).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(await readAdminCheckoutRecovery({ dependencies, input: { ...f.lookup, target: { workspaceId: f.lookup.target.workspaceId } } })).toBeNull();
  await expect(recoverAdminCheckoutLink({ dependencies, input: { ...f.command, target: { workspaceId: f.lookup.target.workspaceId } } })).rejects.toMatchObject({ code: "billing_purchase_not_found" });
  state.removed = true;
  await expect(readAdminCheckoutRecovery({ dependencies, input: f.lookup })).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(inspectAdminCheckoutRecovery({ dependencies, input: f.lookup })).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(recoverAdminCheckoutLink({ dependencies, input: f.command })).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(f.calls).toEqual([]);
  await assertEvidence({ f, linked: false });
});

test.each(["empty", "incomplete", "ambiguous", "unavailable", "no_anchor"] as const)("D1 %s population stays unconfirmed without command/audit/payment/asset changes", async (kind) => {
  const f = await fixture();
  if (kind === "empty") {
    f.sessions.length = 0;
  } else if (kind === "incomplete") {
    f.recoveryProvider.listSessions = async () => ({ data: [], has_more: true });
  } else if (kind === "ambiguous") {
    f.sessions.push({ ...f.sessions[0], id: "cs_second_original" });
  } else if (kind === "unavailable") {
    f.recoveryProvider.listSessions = async () => { throw new Error("controlled_provider_unavailable"); };
  } else {
    await f.db.update(purchases).set({ customerId: null }).where(eq(purchases.id, f.row.id));
    await f.db.update(admissions).set({ checkoutContext: { ...f.context, customerId: undefined } }).where(eq(admissions.admissionId, f.admission.admissionId));
  }
  const inspection = await inspectAdminCheckoutRecovery({ dependencies, input: f.lookup });
  expect(inspection?.resolution).not.toBe("verified_original");
  expect(inspection?.sessionId).toBeNull();
  if (kind === "empty") {
    expect(inspection).toMatchObject({ resolution: "no_match_in_population", coverage: "complete", candidates: [] });
  }
  if (kind === "no_anchor") {
    expect(inspection?.reasons).toContain("no_owned_provider_anchor");
    expect(f.calls).toEqual([]);
  }
  await expect(recoverAdminCheckoutLink({ dependencies, input: f.command })).rejects.toThrow();
  await assertEvidence({ f, linked: false });
});

async function assertEvidence({ f, linked }: { f: Awaited<ReturnType<typeof fixture>>; linked: boolean }) {
  const [purchase] = await f.db.select().from(purchases).where(eq(purchases.id, f.row.id));
  const [admission] = await f.db.select().from(admissions).where(eq(admissions.admissionId, f.admission.admissionId));
  expect(purchase.checkoutSessionId).toBe(linked ? f.command.sessionId : null);
  expect(admission.providerObjectId).toBe(linked ? f.command.sessionId : null);
  const commands = await f.db.select().from(requests).where(and(eq(requests.scopeKey, "checkout-link-recovery"), eq(requests.requestKey, canonical([f.staffId, f.command.requestKey]))));
  const audits = await f.db.select().from(events).where(eq(events.correlationId, f.row.id));
  expect(commands).toHaveLength(linked ? 1 : 0);
  expect(audits).toHaveLength(linked ? 1 : 0);
  if (linked) {
    expect(audits[0]).toMatchObject({ type: "checkout.link_recovered", actorId: f.staffId, reason: f.command.reason });
  }
  expect(await f.db.select().from(snapshots).where(eq(snapshots.workspaceId, f.lookup.target.workspaceId))).toEqual([]);
  expect(await f.db.select().from(facts).where(eq(facts.purchaseId, f.row.id))).toEqual([]);
  expect(await f.db.select().from(fulfillments).where(eq(fulfillments.scopeKey, targetKey(f.lookup.target)))).toEqual([]);
  expect(await f.db.select().from(sources).where(eq(sources.scopeKey, targetKey(f.lookup.target)))).toEqual([]);
  expect(await f.db.select().from(grants).where(eq(grants.scopeKey, targetKey(f.lookup.target)))).toEqual([]);
  expect(await f.db.select().from(ledger).where(eq(ledger.scopeKey, targetKey(f.lookup.target)))).toEqual([]);
}

const dependencies: AdminBillingDependencies = {
  ...createTestAdminBillingDependencies(),
  get runtime() {
    if (!state.runtime) {
      throw new Error("fixture_runtime_missing");
    }
    return state.runtime;
  },
  adapters: { capacities: [], meters: [], resources: [{ kind: "project", async getWorkspaceId({ resourceId }) {
    return !state.removed && resourceId === state.target?.resource?.id ? state.target.workspaceId : null;
  } }] },
  requireAdmin: () => createBillingAdminAccess({ requireSession: async () => ({ userId: state.staffId }),
    identity: createApplicationAdminIdentity() }).requireAdmin(),
  getWorkspace: async ({ workspaceId }) => {
    if (state.removed || workspaceId !== state.target?.workspaceId) {
      throw new ActionError("NOT_FOUND", { key: "Client.BillingPlatform.errorResourceNotFound" });
    }
    return { id: workspaceId, name: "Fixture workspace", slug: "fixture-workspace" };
  },
};
