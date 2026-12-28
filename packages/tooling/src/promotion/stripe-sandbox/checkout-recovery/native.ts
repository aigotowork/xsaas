/** @aiPurpose Prepare one unknown native Checkout while retaining the original attempt and observed Session. */
import "server-only";
import type Stripe from "stripe";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { billingCommerceRequestTable as requests, billingPurchaseTable as purchases } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { createDatabaseClient } from "@xsaas/saas-cloudflare/database/index.ts";
import { createApplicationAdminIdentity } from "@xsaas/saas-server/composition/identity/admin-identity.ts";
import { createApplicationBillingRuntime } from "@xsaas/saas-server/composition/billing/index.ts";
import { requireApplicationBilling } from "@xsaas/saas-server/composition/billing/application.ts";
import { isBanned } from "@xsaas/saas-server/modules/account/ban.ts";
import { billingTargetSchema } from "@xsaas/saas-server/modules/billing/catalog/schemas.ts";
import { readCheckoutRecoveryState } from "@xsaas/saas-server/modules/billing/commerce/recovery/store.ts";
import { startCheckout } from "@xsaas/saas-server/modules/billing/commerce/service.ts";
import { stripeScope } from "@xsaas/saas-server/modules/billing/commerce/scope.ts";
import { canonical, targetFields, targetKey } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { checkoutSetupCommand, requireSetup, validateCheckoutRecoveryAuthority } from "./authority";
import { loseOriginalCheckoutResult } from "./loss";
import type { SandboxCheckoutNativeOriginal, SandboxCheckoutRecoveryAuthority, SandboxCheckoutRecoveryOriginal, SandboxCheckoutSetupRecord, SandboxCheckoutSetupResult } from "./contracts";

const SETUP_SCOPE = "sandbox-checkout-recovery";
const identifier = z.string().min(1).max(ID_MAX_LENGTH);
const originalSchema = z.strictObject({
  purchaseId: identifier, target: billingTargetSchema, sessionId: identifier,
  admissionId: identifier, customerId: identifier, actorId: identifier, workspaceId: identifier, requestKey: identifier
});
const recordSchema = z.strictObject({
  schemaVersion: z.literal(1), command: z.string().max(16000), phase: z.enum(["attempted", "captured"]),
  purchaseId: identifier, admissionId: identifier, customerId: identifier, original: originalSchema.nullable()
});

export async function prepareSandboxCheckout({ authority, database, stripe }: SandboxCheckoutRuntime): Promise<SandboxCheckoutSetupResult> {
  validateCheckoutRecoveryAuthority(authority);
  const ports = nativeSetupPorts({ authority, database, stripe });
  return prepareOriginalCheckout({ authority, stripe, ports });
}

export async function readSandboxCheckout({ authority, database, stripe, forCleanup = false }: SandboxCheckoutRuntime & { forCleanup?: boolean }): Promise<SandboxCheckoutSetupResult> {
  validateCheckoutRecoveryAuthority(authority);
  const ports = nativeSetupPorts({ authority, database, stripe });
  await ports.authorize();
  const saved = await ports.readRecord();
  return saved ? readOriginalSetupResult({ record: saved, ports, checkEffects: !forCleanup }) : unknownSetup(null);
}

export async function prepareOriginalCheckout({ authority, stripe, ports }: {
  authority: SandboxCheckoutRecoveryAuthority; stripe: Stripe; ports: SandboxCheckoutSetupPorts;
}): Promise<SandboxCheckoutSetupResult> {
  await ports.authorize();
  const saved = await ports.readRecord();
  if (saved) {
    return readOriginalSetupResult({ record: saved, ports });
  }
  // An existing original with no retained attempt has unknown provider history; never recreate it.
  const previous = await ports.readOriginal();
  requireSetup(previous === null, "untracked_original");
  await ports.assertNoEffects();
  const loss = await loseOriginalCheckoutResult({
    stripe, authority, readOriginal: ports.readOriginal,
    attempt: ports.attempt, capture: ports.capture, start: ports.start
  });
  let retained: SandboxCheckoutSetupRecord | null = null;
  try {
    retained = await ports.readRecord();
    if (retained?.phase === "captured" && loss.lost) {
      return await readOriginalSetupResult({ record: retained, ports });
    }
  } catch {
    // Verification failure cannot discard the observed provider identity needed for owned cleanup.
  }
  return {
    status: "unknown", original: loss.observed ?? retained?.original ?? null,
    purchaseId: loss.observed?.purchaseId ?? retained?.purchaseId ?? null, reason: "setup_incomplete"
  };
}

interface SandboxCheckoutRuntime {
  authority: SandboxCheckoutRecoveryAuthority;
  database: D1Database;
  stripe: Stripe;
}
export interface SandboxCheckoutSetupPorts {
  authorize: () => Promise<void>;
  readRecord: () => Promise<SandboxCheckoutSetupRecord | null>;
  readOriginal: () => Promise<SandboxCheckoutNativeOriginal | null>;
  attempt: (original: SandboxCheckoutNativeOriginal) => Promise<void>;
  capture: (original: SandboxCheckoutRecoveryOriginal) => Promise<void>;
  start: () => Promise<unknown>;
  assertNoEffects: () => Promise<void>;
}

function nativeSetupPorts({ authority, database, stripe }: SandboxCheckoutRuntime): SandboxCheckoutSetupPorts {
  const db = createDatabaseClient({ session: database.withSession("first-primary") });
  const runtime = createApplicationBillingRuntime({ db });
  const input = authority.checkout;
  const command = checkoutSetupCommand(authority);
  const requestKey = canonical([targetKey(input.target), input.actorId, input.requestKey]);
  const receiptWhere = and(eq(requests.scopeKey, SETUP_SCOPE), eq(requests.requestKey, requestKey));
  const ports: SandboxCheckoutSetupPorts = {
    async authorize() {
      requireSetup(await createApplicationAdminIdentity().isLiveAdmin({ userId: authority.staffUserId }), "live_staff");
      const [buyer, team] = await Promise.all([
        db.select().from(userTable).where(eq(userTable.id, input.actorId)).get(),
        db.select({ personalOwnerId: teamTable.personalOwnerId }).from(teamTable).where(eq(teamTable.id, input.target.workspaceId)).get(),
      ]);
      requireSetup(buyer && !isBanned(buyer) && team?.personalOwnerId === input.actorId, "owned_buyer_workspace");
      const scope = await stripeScope({ stripe, config: requireApplicationBilling().getProviderConfiguration() });
      requireSetup(scope.accountId === authority.accountId && scope.mode === "test"
        && stripe.getApiField("version") === authority.apiVersion, "provider_authority");
    },
    async readRecord() {
      const row = await db.select().from(requests).where(receiptWhere).get();
      if (!row) {
        return null;
      }
      const saved = recordSchema.parse(JSON.parse(row.parameters));
      requireSetup(saved.command === command && row.workspaceId === input.target.workspaceId
        && row.resourceKind === (input.target.resource?.kind ?? null) && row.resourceId === (input.target.resource?.id ?? null), "setup_command_conflict");
      requireSetup(saved.phase === "captured" ? saved.original !== null : saved.original === null, "setup_record");
      return saved;
    },
    async readOriginal() {
      const row = await db.select({ id: purchases.id }).from(purchases).where(and(eq(purchases.scopeKey, targetKey(input.target)),
        eq(purchases.requestKey, input.requestKey))).get();
      if (!row) {
        return null;
      }
      const state = await readCheckoutRecoveryState({ input: { purchaseId: row.id, target: input.target }, runtime });
      requireSetup(state && state.row.requestPayload === canonical(input) && state.row.actorId === input.actorId
        && state.row.providerScope.accountId === authority.accountId && state.row.providerScope.mode === "test" && state.row.providerScope.provider === "stripe"
        && state.admission?.checkoutContext && state.local.purchase.customerId
        && state.admission.checkoutContext.customerId === state.local.purchase.customerId, "native_original");
      return { purchase: state.local.purchase, admissionId: state.admission.admissionId, admissionSessionId: state.admission.providerObjectId };
    },
    async attempt(original) {
      requireSetup(original.purchase.customerId, "customer_anchor");
      const customerId = original.purchase.customerId;
      const [team, customer] = await Promise.all([
        db.select({ stripeCustomerId: teamTable.stripeCustomerId }).from(teamTable).where(eq(teamTable.id, input.target.workspaceId)).get(),
        stripe.customers.retrieve(customerId),
      ]);
      requireSetup(team?.stripeCustomerId === customerId && customer.id === customerId && !customer.deleted && customer.livemode === false, "customer_anchor");
      await ports.assertNoEffects();
      const record: SandboxCheckoutSetupRecord = {
        schemaVersion: 1, command, phase: "attempted", purchaseId: original.purchase.id,
        admissionId: original.admissionId, customerId, original: null
      };
      // Unique original buyer command wins before the only remote create; conflict never delegates to Stripe.
      await db.insert(requests).values({
        ...targetFields(input.target), scopeKey: SETUP_SCOPE, requestKey,
        parameters: canonical(record), createdAt: Date.now()
      });
    },
    async capture(original) {
      const saved = await ports.readRecord();
      requireSetup(saved && saved.phase === "attempted" && saved.purchaseId === original.purchaseId
        && saved.admissionId === original.admissionId && saved.customerId === original.customerId, "capture_original");
      const next: SandboxCheckoutSetupRecord = { ...saved, phase: "captured", original };
      const changed = await db.update(requests).set({ parameters: canonical(next) })
        .where(and(receiptWhere, eq(requests.parameters, canonical(saved)))).returning({ id: requests.id });
      requireSetup(changed.length === 1, "capture_conflict");
    },
    start: () => startCheckout({ ...input, runtime }),
    async assertNoEffects() {
      const count = await db.get<{ count: number }>(sql`select
        (select count(*) from commerce_payment_snapshot where "workspaceId" = ${input.target.workspaceId}) +
        (select count(*) from billing_payment_fact where "purchaseId" in
          (select id from billing_purchase where "workspaceId" = ${input.target.workspaceId})) +
        (select count(*) from billing_fulfillment where "workspaceId" = ${input.target.workspaceId}) +
        (select count(*) from billing_source where "workspaceId" = ${input.target.workspaceId}) +
        (select count(*) from billing_grant where "workspaceId" = ${input.target.workspaceId}) +
        (select count(*) from billing_ledger where "workspaceId" = ${input.target.workspaceId}) as count`);
      requireSetup(count?.count === 0, "unexpected_financial_effects");
    },
  };
  return ports;
}

async function readOriginalSetupResult({ record, ports, checkEffects = true }: {
  record: SandboxCheckoutSetupRecord; ports: SandboxCheckoutSetupPorts; checkEffects?: boolean;
}): Promise<SandboxCheckoutSetupResult> {
  if (!record.original) {
    return unknownSetup(record.purchaseId);
  }
  const current = await ports.readOriginal();
  const original = record.original;
  requireSetup(current && current.purchase.id === original.purchaseId && current.admissionId === original.admissionId
    && current.purchase.customerId === original.customerId && current.purchase.actorId === original.actorId
    && current.purchase.requestKey === original.requestKey && canonical(current.purchase.target) === canonical(original.target)
    && original.workspaceId === original.target.workspaceId && record.purchaseId === original.purchaseId
    && record.admissionId === original.admissionId && record.customerId === original.customerId, "retained_original");
  if (checkEffects) {
    await ports.assertNoEffects();
  }
  const purchaseLink = current.purchase.checkoutSessionId;
  const admissionLink = current.admissionSessionId;
  if (purchaseLink === null && admissionLink === null) {
    requireSetup(current.purchase.status === "pending", "original_status");
    return { status: "ready", reason: "original_unlinked", purchaseId: original.purchaseId, original };
  }
  requireSetup(purchaseLink === original.sessionId && admissionLink === original.sessionId, "unexpected_links");
  return { status: "linked", reason: "original_already_linked", purchaseId: original.purchaseId, original };
}

function unknownSetup(purchaseId: string | null): SandboxCheckoutSetupResult {
  return { status: "unknown", reason: "no_observed_session", original: null, purchaseId };
}
