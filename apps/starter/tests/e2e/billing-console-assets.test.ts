/** @aiPurpose Accept customer-source investigation and consumption evidence/return navigation against real persisted facts. */
import { expect, test } from "vitest";
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { quoteUsage } from "@xsaas/saas-server/modules/billing/catalog/pricing.ts";
import { quotaWindows } from "@xsaas/saas-server/modules/billing/fulfillment/calendar.ts";
import { targetFields } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { clickAppRole, expectAppPathname, expectAppRole, expectAppRoleText, expectAppText, expectNoAppText, fillAppLabel, getAppCurrentUrl, navigateAppFrame } from "./app-frame";
import { createVerifiedUserInLocalD1, DEFAULT_MESSAGES, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { scaleE2ETimeout } from "./e2e-environment.mjs";

const copy = DEFAULT_MESSAGES.Client.Admin.Billing.AssetsConsole;
const registry = getCatalogRegistry();
const wallet = registry.document.wallets[0];
const meter = registry.document.meters.find((entry) => entry.debits.some((debit) => debit.kind === "credit" && debit.wallet.id === wallet?.id));

test("finds a customer and separates exact current rights, legacy sources and including-resource records", async () => {
  const workspaceId = await signInAdmin();
  await navigateAppFrame("/admin/billing/workspaces");
  await fillAppLabel({ label: copy.search, value: workspaceId });
  await clickAppRole("button", copy.search, { exact: true });
  await expectAppRoleText({ role: "row", name: workspaceId, text: copy.personal, exact: true });
  await clickAppRole("link", copy.open, { exact: true, withinRow: workspaceId });
  await expectAppPathname(`/admin/billing/workspaces/${workspaceId}`);
  await expectAppText(copy.currentTitle, { exact: true });
  await expectAppText(copy.recoveryHelp, { exact: true });
  await clickAppRole("button", copy.sources);
  await expectAppText(copy.legacy, { exact: true });
  await expectNoAppText(copy.revoke, { exact: true });
  await clickAppRole("link", copy.resources, { exact: true });
  await expectAppText(copy.resourcesHelp, { exact: true });
  await expectNoAppText(copy.currentTitle, { exact: true });
  await clickAppRole("link", copy.workspace, { exact: true });
  await expectAppText(copy.currentTitle, { exact: true });
}, scaleE2ETimeout(45_000));

test.skipIf(!wallet || !meter)("follows a filtered operation through prices, allocations and independently paged evidence, then returns to the same result", async () => {
  const workspaceId = await signInAdmin();
  const fixture = await seedOperation({ workspaceId });
  const query = new URLSearchParams({ scope: "workspace", workspaceId, businessOperation: fixture.businessOperation, state: "committed", timeField: "updatedAt" });
  await navigateAppFrame(`/admin/billing/operations?${query}`);
  await expectAppRoleText({ role: "row", name: fixture.operationId, text: "28", exact: true });
  await expectAppRoleText({ role: "row", name: fixture.operationId, text: "3", exact: true });
  await clickAppRole("link", fixture.operationId, { exact: true });
  await expectAppPathname(`/admin/billing/operations/${fixture.operationId}`);
  await expectAppText(copy.operationDetail, { exact: true });
  await expectAppText(copy.adapterHelp, { exact: true });
  await expectAppRoleText({ role: "row", name: fixture.bucketId, text: fixture.grantId, exact: true });
  await expectAppText(fixture.sourceKey, { exact: true });
  await expectAppText(copy.allocationHelp, { exact: true });
  await expectNoAppText('"schemaVersion": 1');
  await clickAppRole("link", copy.nextEvents, { exact: true });
  await expect.poll(() => new URL(getAppCurrentUrl()).searchParams.has("eventsCursor"),
    { timeout: scaleE2ETimeout(10_000) }).toBe(true);
  expect(new URL(getAppCurrentUrl()).searchParams.has("allocationsCursor")).toBe(false);
  await expectAppText(fixture.sourceKey, { exact: true });
  await clickAppRole("link", copy.back, { exact: true });
  await expectAppPathname("/admin/billing/operations");
  expect(new URL(getAppCurrentUrl()).searchParams.get("scope")).toBe("workspace");
  expect(new URL(getAppCurrentUrl()).searchParams.get("businessOperation")).toBe(fixture.businessOperation);
  await expectAppRole("link", fixture.operationId, { exact: true });
  const review = `/admin/billing/reviews/operation/${fixture.operationId}?returnTo=%2Fadmin%2Fbilling`;
  await navigateAppFrame(`/admin/billing/operations/${fixture.operationId}?${new URLSearchParams({ returnTo: review })}`);
  await clickAppRole("link", copy.back, { exact: true });
  await expectAppPathname(`/admin/billing/reviews/operation/${fixture.operationId}`);
}, scaleE2ETimeout(60_000));

async function signInAdmin(): Promise<string> {
  const email = `assets-console-${crypto.randomUUID()}@example.invalid`;
  await createVerifiedUserInLocalD1({ email, role: "admin" });
  await signInWithPassword({ email, password: SEEDED_USER_PASSWORD });
  return queryLocalD1({ sql: `SELECT t.id FROM team t JOIN user u ON t.personalOwnerId = u.id WHERE u.email = ${sqlStringLiteral(email)}` });
}

async function seedOperation({ workspaceId }: { workspaceId: string }) {
  if (!meter || !wallet) {
    throw new Error("billing_console_meter_fixture_missing");
  }
  const now = Date.now() - 1_000;
  const operationId = crypto.randomUUID();
  const sourceRecordId = crypto.randomUUID();
  const sourceKey = `manual:${crypto.randomUUID()}`;
  const businessOperation = `console-${crypto.randomUUID()}`;
  const target = targetFields({ workspaceId });
  const packageRef = registry.document.packages[0];
  const charges = quoteUsage({ registry, meter, usage: 28 }).charges.map((charge) => {
    if (charge.kind === "credit") {
      return charge;
    }
    const window = quotaWindows({ anchor: now, startsAt: now, expiresAt: now + 1, period: charge.period })[0];
    return { ...charge, period: { start: window.start, end: window.end } };
  });
  const actual = quoteUsage({ registry, meter, usage: 3 }).charges;
  const settledCharges = charges.map((charge, index) => ({ ...charge, amount: actual[index].amount }));
  const buckets: { bucketId: string; grantId: string; reserved: number; consumed: number; index: number }[] = [];
  // Persist a coherent native read fixture; D1 domain tests separately prove the real mutation lifecycle.
  await insertFixture({ table: "billing_source", row: { ...target, sourceRecordId, sourceKey, sourceKind: "manual", sourceId: sourceKey, parameters: "{}", createdAt: now } });
  for (const [index, charge] of charges.entries()) {
    const grantId = crypto.randomUUID();
    const bucketId = crypto.randomUUID();
    const balanceId = crypto.randomUUID();
    const issued = charge.amount * 2;
    const consumed = settledCharges[index].amount;
    const period = "period" in charge ? { periodStart: charge.period.start, periodEnd: charge.period.end } : { periodStart: null, periodEnd: null };
    await insertFixture({ table: "billing_grant", row: { ...target, grantId, sourceRecordId, sourceKey, sourceKind: "manual", sourceId: sourceKey, effectId: `effect-${index}`,
      packageId: packageRef.id, packageRevision: packageRef.revision, kind: charge.kind, definitionId: charge.definition.id, definitionRevision: charge.definition.revision,
      unit: charge.unit, amount: issued, mode: "add", startsAt: now, expiresAt: null, ...period, revokedAt: null, version: 0, createdAt: now } });
    await insertFixture({ table: "billing_balance", row: { ...target, balanceId, kind: charge.kind, definitionId: charge.definition.id, unit: charge.unit, ...period, version: 1 } });
    await insertFixture({ table: "billing_bucket", row: { ...target, bucketId, balanceId, grantId, kind: charge.kind, definitionId: charge.definition.id, definitionRevision: charge.definition.revision,
      unit: charge.unit, available: issued - consumed, held: 0, consumed, expired: 0, reversed: 0, startsAt: now, expiresAt: null,
      ...period, revoked: 0, version: 1, createdAt: now } });
    const eventId = crypto.randomUUID();
    await insertFixture({ table: "billing_event", row: { ...target, eventId, schemaVersion: 1, requestKey: crypto.randomUUID(), type: "grant.issued", operationId: null,
      grantId, actorKind: "system", actorId: "console-fixture", reason: "read fixture", correlationId: operationId, sourceKey, sourceId: sourceKey,
      packageId: packageRef.id, packageRevision: packageRef.revision, meterId: null, meterRevision: null, fulfillmentId: null,
      change: { kind: "grant", action: "issued", definition: charge.definition, unit: charge.unit, amount: issued }, occurredAt: now, createdAt: now } });
    await insertFixture({ table: "billing_ledger", row: { ...target, entryId: crypto.randomUUID(), eventId, bucketId, operationId: null,
      availableDelta: issued, heldDelta: 0, consumedDelta: 0, expiredDelta: 0, reversedDelta: 0, createdAt: now } });
    buckets.push({ bucketId, grantId, reserved: charge.amount, consumed, index });
  }
  await insertFixture({ table: "billing_operation", row: { ...target, operationId, requestKey: crypto.randomUUID(), businessOperation, actorKind: "system", actorId: "console-fixture",
    correlationId: operationId, meterId: meter.id, meterRevision: meter.revision, upperBound: 28, actualUsage: 3,
    charges, settledCharges, state: "committed", evidence: "three completed", version: 1, createdAt: now, updatedAt: now + 30 } });
  for (const bucket of buckets) {
    await insertFixture({ table: "billing_allocation", row: { allocationId: crypto.randomUUID(), operationId, bucketId: bucket.bucketId, amount: bucket.reserved, consumed: bucket.consumed } });
  }
  for (let index = 0; index < 30; index++) {
    const eventId = crypto.randomUUID();
    const committed = index === 29;
    const usage = Math.min(index + 1, 28);
    const phaseCharges = quoteUsage({ registry, meter, usage: committed ? 3 : usage }).charges;
    await insertFixture({ table: "billing_event", row: { ...target, eventId, schemaVersion: 1, requestKey: crypto.randomUUID(),
      type: committed ? "usage.committed" : index === 0 ? "usage.reserved" : index === 28 ? "usage.started" : "usage.extended",
      operationId, grantId: null, actorKind: "system", actorId: "console-fixture", reason: "read fixture", correlationId: operationId,
      sourceKey: null, sourceId: null, packageId: null, packageRevision: null, meterId: meter.id, meterRevision: meter.revision, fulfillmentId: null,
      change: { kind: "usage", state: committed ? "committed" : index === 28 ? "started" : "reserved", upperBound: usage, actualUsage: committed ? 3 : null,
        charges: charges.map((charge, chargeIndex) => ({ ...charge, amount: phaseCharges[chargeIndex].amount })) }, occurredAt: now + index, createdAt: now + index } });
    if (index === 28) {
      continue;
    }
    const previous = quoteUsage({ registry, meter, usage: Math.max(0, usage - 1) }).charges;
    for (const bucket of buckets) {
      const amount = phaseCharges[bucket.index].amount - previous[bucket.index].amount;
      const delta = committed ? { availableDelta: bucket.reserved - bucket.consumed, heldDelta: -bucket.reserved, consumedDelta: bucket.consumed }
        : { availableDelta: -amount, heldDelta: amount, consumedDelta: 0 };
      await insertFixture({ table: "billing_ledger", row: { ...target, entryId: crypto.randomUUID(), eventId, bucketId: bucket.bucketId, operationId, ...delta, expiredDelta: 0, reversedDelta: 0, createdAt: now + index } });
    }
  }
  const { bucketId, grantId } = buckets[0];
  return { operationId, bucketId, grantId, businessOperation, sourceKey };
}

async function insertFixture({ table, row }: { table: string; row: Record<string, unknown> }): Promise<void> {
  const columns = Object.keys(row).map((name) => `"${name}"`).join(", ");
  const values = Object.values(row).map((value) => value === null ? "NULL" : typeof value === "number" ? String(value) : sqlStringLiteral(typeof value === "string" ? value : JSON.stringify(value))).join(", ");
  await queryLocalD1({ sql: `INSERT INTO ${table} (${columns}) VALUES (${values})` });
}
