/** @aiPurpose Verify the signed-in billing history route, locale copy, URL filters and disabled fallback. */
import { expect, test } from "vitest";
import { SESSION_COOKIE_NAME } from "../../config/constants";
import { DEFAULT_LOCALE } from "../../config/i18n/config";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { quoteUsage } from "@xsaas/saas-server/modules/billing/catalog/pricing.ts";
import { quotaWindows } from "@xsaas/saas-server/modules/billing/fulfillment/calendar.ts";
import { targetFields } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import type { BalanceCharge, UsageOperation } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import type { billingEventTable, billingOperationTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { observeAppTask, clickAppRole, expectAppPathname, expectAppRole, expectAppRoleText, expectAppText, expectAppTextOneOf, expectNoAppText, fetchAppPath, fillAppLabel, getAppCookie, getAppCurrentUrl, navigateAppFrame } from "./app-frame";
import { createVerifiedUserInLocalD1, DEFAULT_MESSAGES, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { uniqueSuffix } from "./team-helpers";
import { scaleE2ETimeout } from "./e2e-environment.mjs";

const COPY = DEFAULT_MESSAGES.Client.BillingPlatform;
const registry = getCatalogRegistry();
const meter = registry.document.meters.find((entry) => entry.scope.kind === "workspace" && entry.usageUnit.maximum >= 4 && entry.debits.length > 0);

test("keeps a personal workspace target in history filters and handles unconfigured billing", async () => {
  const email = `billing-history-${uniqueSuffix()}@example.com`;
  await createVerifiedUserInLocalD1({ email });
  await signInWithPassword({ email, password: SEEDED_USER_PASSWORD });
  const workspaceId = (await queryLocalD1({ sql: `SELECT t.id FROM team t JOIN user u ON t.personalOwnerId = u.id WHERE u.email = ${sqlStringLiteral(email)};` })).trim();
  expect(workspaceId).not.toBe("");
  await observeAppTask({ run: async (mark) => {
    await navigateAppFrame(`/dashboard/billing/history?workspaceId=${encodeURIComponent(workspaceId)}`);
    await expectAppPathname("/dashboard/billing/history");
    const visible = await expectAppTextOneOf([COPY.description, COPY.disabled]);
    mark("data-ready");
    if (visible === COPY.disabled) {
      await expectAppText(COPY.disabled, { exact: true });
      mark("usable");
      return;
    }
    await expectAppRole("heading", COPY.title, { exact: true });
    await expectAppText(DEFAULT_MESSAGES.Client.Dashboard.Workspace.personalName, { exact: true });
    await fillAppLabel({ label: COPY.from, value: "2026-01-01" });
    await clickAppRole("button", COPY.apply, { exact: true });
    await expectAppRole("heading", COPY.title, { exact: true });
    expect(new URL(getAppCurrentUrl()).searchParams.get("workspaceId")).toBe(workspaceId);
    expect(new URL(getAppCurrentUrl()).searchParams.get("from")).toBe("2026-01-01");
    mark("usable");
    await navigateAppFrame(`/dashboard/billing/history?workspaceId=${encodeURIComponent(workspaceId)}&cursor=invalid-cursor`);
    await expectAppText(COPY.errorInvalidFilters, { exact: true });
    await clickAppRole("link", COPY.reset, { exact: true });
    await expectAppRole("heading", COPY.title, { exact: true });
    expect(new URL(getAppCurrentUrl()).searchParams.get("workspaceId")).toBe(workspaceId);
  } });
}, scaleE2ETimeout(40_000));

test("refuses billing history for a workspace outside the caller's live membership", async () => {
  const email = `billing-isolation-${uniqueSuffix()}@example.com`;
  await createVerifiedUserInLocalD1({ email });
  await signInWithPassword({ email, password: SEEDED_USER_PASSWORD });
  await navigateAppFrame(`/dashboard/billing/history?workspaceId=foreign-${uniqueSuffix()}`);
  await expectAppText(COPY.noPermission, { exact: true });
}, scaleE2ETimeout(30_000));

test.skipIf(!meter)("renders one committed operation with exact charges and a private-safe phase timeline", async (context) => {
  const email = `billing-populated-${uniqueSuffix()}@example.com`;
  await createVerifiedUserInLocalD1({ email });
  await signInWithPassword({ email, password: SEEDED_USER_PASSWORD });
  const workspaceId = (await queryLocalD1({ sql: `SELECT t.id FROM team t JOIN user u ON t.personalOwnerId = u.id WHERE u.email = ${sqlStringLiteral(email)};` })).trim();
  const path = `/dashboard/billing/history?workspaceId=${encodeURIComponent(workspaceId)}`;
  await navigateAppFrame(path);
  if (await expectAppTextOneOf([COPY.description, COPY.disabled]) === COPY.disabled) {
    context.skip();
  }
  const operation = await seedCommittedOperation({ workspaceId });
  await navigateAppFrame(path);
  const reserved = operation.charges.map((charge) => `${charge.amount} ${charge.unit}`).join(" + ");
  const settled = operation.settledCharges.map((charge) => `${charge.amount} ${charge.unit}`).join(" + ");
  await expectAppRoleText({ role: "row", name: operation.businessOperation, text: reserved, exact: true });
  await expectAppRoleText({ role: "row", name: operation.businessOperation, text: settled, exact: true });
  await expectAppRoleText({ role: "row", name: operation.businessOperation, text: `${operation.operationId} · ${operation.meter.id}@${operation.meter.revision}`, exact: true });
  const session = await getAppCookie(SESSION_COOKIE_NAME);
  expect(session).toBeTruthy();
  const response = await fetchAppPath(path, { headers: { Cookie: `${SESSION_COOKIE_NAME}=${session}` } });
  expect(response.status).toBe(200);
  const html = await response.text();
  const rows = html.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/g) ?? [];
  expect(rows.filter((row) => row.includes(operation.operationId))).toHaveLength(1);
  await clickAppRole("link", operation.businessOperation, { exact: true });
  await expectAppText(COPY.timeline, { exact: true });
  const t = await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.BillingPlatform" });
  for (const type of ["reserved", "started", "committed"]) {
    await expectAppRoleText({ role: "list", name: COPY.timeline, text: t("event", { type }), exact: true });
  }
  const detail = await fetchAppPath(new URL(getAppCurrentUrl()).pathname + new URL(getAppCurrentUrl()).search, {
    headers: { Cookie: `${SESSION_COOKIE_NAME}=${session}` },
  });
  expect(detail.status).toBe(200);
  const detailHtml = await detail.text();
  for (const token of [operation.requestKey, operation.correlationId, operation.initiatingActor.id, operation.evidence!]) {
    await expectNoAppText(token);
    expect(detailHtml).not.toContain(token);
  }
}, scaleE2ETimeout(45_000));

async function seedCommittedOperation({ workspaceId }: { workspaceId: string }): Promise<UsageOperation> {
  if (!meter) {
    throw new Error("billing_meter_fixture_missing");
  }
  const now = Date.now();
  const operation: UsageOperation = {
    operationId: crypto.randomUUID(), target: { workspaceId }, requestKey: `private-request-${crypto.randomUUID()}`,
    businessOperation: `read-history-${uniqueSuffix()}`, initiatingActor: { kind: "system", id: `private-actor-${crypto.randomUUID()}` },
    correlationId: `private-execution-${crypto.randomUUID()}`, meter: { id: meter.id, revision: meter.revision },
    upperBound: 4, actualUsage: 2, charges: fixtureCharges({ usage: 4, now }), settledCharges: fixtureCharges({ usage: 2, now }),
    state: "committed", evidence: `private-evidence-${crypto.randomUUID()}`, createdAt: now, updatedAt: now + 2,
  };
  const row: typeof billingOperationTable.$inferInsert = {
    ...targetFields(operation.target), operationId: operation.operationId, requestKey: operation.requestKey,
    businessOperation: operation.businessOperation, actorKind: operation.initiatingActor.kind, actorId: operation.initiatingActor.id,
    correlationId: operation.correlationId, meterId: meter.id, meterRevision: meter.revision,
    upperBound: operation.upperBound, actualUsage: operation.actualUsage, charges: operation.charges, settledCharges: operation.settledCharges,
    state: operation.state, evidence: operation.evidence, version: 1, createdAt: operation.createdAt, updatedAt: operation.updatedAt,
  };
  // This fixture tests rendering of persisted native facts; the D1 facade suite exercises their real lifecycle.
  await insertHistoryFixture({ table: "billing_operation", row });
  for (const [index, state] of (["reserved", "started", "committed"] as const).entries()) {
    const event: typeof billingEventTable.$inferInsert = {
      ...targetFields(operation.target), eventId: crypto.randomUUID(), schemaVersion: 1, requestKey: `${operation.requestKey}:${state}`,
      type: `usage.${state}`, operationId: operation.operationId, actorKind: operation.initiatingActor.kind,
      actorId: operation.initiatingActor.id, reason: operation.evidence!, correlationId: operation.correlationId,
      meterId: meter.id, meterRevision: meter.revision, occurredAt: now + index, createdAt: now + index,
      change: { kind: "usage", state, upperBound: operation.upperBound, actualUsage: state === "committed" ? operation.actualUsage : null,
        charges: state === "committed" ? operation.settledCharges : operation.charges },
    };
    await insertHistoryFixture({ table: "billing_event", row: event });
  }
  return operation;
}

function fixtureCharges({ usage, now }: { usage: number; now: number }): BalanceCharge[] {
  if (!meter) {
    throw new Error("billing_meter_fixture_missing");
  }
  return quoteUsage({ registry, meter, usage }).charges.map((charge) => {
    if (charge.kind === "credit") {
      return charge;
    }
    const window = quotaWindows({ anchor: now, startsAt: now, expiresAt: now + 1, period: charge.period })[0];
    return { ...charge, period: { start: window.start, end: window.end } };
  });
}

async function insertHistoryFixture({ table, row }: {
  table: "billing_operation" | "billing_event";
  row: typeof billingOperationTable.$inferInsert | typeof billingEventTable.$inferInsert;
}): Promise<void> {
  const columns = Object.keys(row).map((column) => `"${column}"`).join(", ");
  const values = Object.values(row).map((value) => {
    if (value === null) {
      return "NULL";
    }
    return typeof value === "number" ? String(value) : sqlStringLiteral(typeof value === "string" ? value : JSON.stringify(value));
  }).join(", ");
  await queryLocalD1({ sql: `INSERT INTO ${table} (${columns}) VALUES (${values});` });
}
