/** @aiPurpose Pin bounded browser inputs and the response projections with runtime schemas. */
import { expect, test } from "vitest";
import { DEFAULT_LOCALE, LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { adminFinanceReadsContract } from "@xsaas/saas-server/contracts/browser/admin-finance-reads.ts";
import { BILLING_QUERY_CURSOR_MAX_LENGTH, BILLING_QUERY_MAX_DAYS, BILLING_QUERY_MAX_LIMIT } from "@xsaas/saas-server/modules/billing/queries/contracts.ts";
import { fixture as catalogFixture } from "../catalog/tests/fixtures";
import { adminCatalogCollectionReadSchema, adminCatalogDetailReadSchema, adminCatalogBindingsReadSchema, adminOperationDetailReadSchema, adminBillingReviewObjectReadSchema, adminBillingHistoryReadSchema, adminBillingWorkspaceReadSchema, adminFinanceEmptyReadSchema, adminBillingWorkspaceHeaderViewSchema, adminBillingChoicesViewSchema } from "./admin-read-views";

test("every financial read retains private live-admin admission and its own stable operation identity", () => {
  for (const [operationId, contract] of Object.entries(adminFinanceReadsContract)) {
    expect(contract["~orpc"].route.operationId).toBe(operationId);
    expect(contract["~orpc"].meta).toMatchObject({ auth: "admin", serverAction: "admin-finance-reads" });
    // Existing financial history stays readable when new checkout is disabled.
    expect(contract["~orpc"].meta.capability).toBeUndefined();
  }
  expect(adminFinanceReadsContract).not.toHaveProperty("readCheckoutRecovery");
});

test("catalog inputs select an application locale and an exact immutable revision", () => {
  for (const locale of LOCALES) {
    expect(adminCatalogCollectionReadSchema.parse({ locale, query: {} }).query).toMatchObject({ collection: "products", page: 1 });
    expect(adminCatalogDetailReadSchema.parse({ locale, identity: { collection: "products", id: "retained-product", revision: 7 } }).identity.revision).toBe(7);
  }
  expect(adminCatalogBindingsReadSchema.safeParse({ locale: `${LOCALES.join("-")}-unsupported` }).success).toBe(false);
  expect(adminCatalogDetailReadSchema.safeParse({ locale: DEFAULT_LOCALE, identity: { collection: "products", id: "retained-product", revision: 0 } }).success).toBe(false);
  expect(adminCatalogCollectionReadSchema.safeParse({ locale: DEFAULT_LOCALE, query: { search: "x".repeat(301) } }).success).toBe(false);
});

test.each(["allocationsCursor", "eventsCursor", "ledgerCursor"] as const)("operation detail bounds %s independently", (key) => {
  const input = { input: { scope: { kind: "platform" }, operationId: "original-operation" } };
  expect(adminOperationDetailReadSchema.safeParse({ ...input, [key]: "c".repeat(BILLING_QUERY_CURSOR_MAX_LENGTH) }).success).toBe(true);
  expect(adminOperationDetailReadSchema.safeParse({ ...input, [key]: "c".repeat(BILLING_QUERY_CURSOR_MAX_LENGTH + 1) }).success).toBe(false);
});

test("purchase queries retain explicit scopes and canonical page/time ceilings", () => {
  const schema = adminFinanceReadsContract.readConsolePurchases["~orpc"].inputSchema;
  expect(schema).toBeDefined();
  if (!schema) {
    throw new Error("readConsolePurchases input schema is required");
  }
  const input = { scope: { kind: "workspace", workspaceId: "workspace", includeResources: true }, page: { limit: BILLING_QUERY_MAX_LIMIT }, time: { from: 0, until: BILLING_QUERY_MAX_DAYS * 86_400_000 } };
  expect(schema.safeParse(input).success).toBe(true);
  expect(schema.safeParse({ ...input, page: { limit: BILLING_QUERY_MAX_LIMIT + 1 } }).success).toBe(false);
  expect(schema.safeParse({ ...input, page: { cursor: "c".repeat(BILLING_QUERY_CURSOR_MAX_LENGTH + 1) } }).success).toBe(false);
  expect(schema.safeParse({ ...input, time: { from: 0, until: input.time.until + 1 } }).success).toBe(false);
  expect(schema.safeParse({ ...input, time: { from: 100, until: 100 } }).success).toBe(false);
  expect(schema.safeParse({ page: input.page }).success).toBe(false);
});

test("review detail carries an exact subject with an independently bounded review page", () => {
  const input = { subject: { kind: "payment", id: "payment-fact" }, reviews: { scope: { kind: "platform" }, page: { limit: 25, cursor: "review-cursor" } } };
  expect(adminBillingReviewObjectReadSchema.parse(input)).toEqual(input);
  expect(adminBillingReviewObjectReadSchema.safeParse({ ...input, reviews: { ...input.reviews, page: { cursor: "c".repeat(BILLING_QUERY_CURSOR_MAX_LENGTH + 1) } } }).success).toBe(false);
});

test("history retains the native paired-resource rule and current assets take a complete target", () => {
  expect(adminBillingHistoryReadSchema.safeParse({ workspaceId: "workspace", input: { resourceKind: "project" } }).success).toBe(false);
  expect(adminBillingHistoryReadSchema.parse({ workspaceId: "workspace", input: { view: "ledger", resourceKind: "project", resourceId: "project-id" } }).input).toMatchObject({ view: "ledger", resourceKind: "project", resourceId: "project-id" });
  const schema = adminFinanceReadsContract.readCurrentAssets["~orpc"].inputSchema;
  expect(schema).toBeDefined();
  if (!schema) {
    throw new Error("readCurrentAssets input schema is required");
  }
  expect(schema.safeParse({ workspaceId: "workspace", resource: { kind: "project" } }).success).toBe(false);
  expect(schema.safeParse({ workspaceId: "workspace", resource: { kind: "project", id: "project-id" } }).success).toBe(true);
  expect(adminBillingWorkspaceReadSchema.safeParse({ workspaceId: "w".repeat(ID_MAX_LENGTH + 1) }).success).toBe(false);
});

test("empty reads accept no caller authority and runtime response projections admit only their native data", () => {
  expect(adminFinanceEmptyReadSchema.safeParse({ actorId: "forged-staff" }).success).toBe(false);
  expect(adminBillingWorkspaceHeaderViewSchema.parse({ id: "workspace", name: "Workspace", slug: "workspace" })).toEqual({ id: "workspace", name: "Workspace", slug: "workspace" });
  expect(adminBillingWorkspaceHeaderViewSchema.safeParse({ id: "workspace", name: "Workspace", slug: "workspace", providerSecret: "private" }).success).toBe(false);
  const document = catalogFixture();
  const choices = { packages: document.packages, wallets: document.wallets };
  expect(adminBillingChoicesViewSchema.parse(choices)).toEqual(choices);
  expect(adminBillingChoicesViewSchema.safeParse({ ...choices, runtime: { secret: "private" } }).success).toBe(false);
});
