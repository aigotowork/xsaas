/** @aiPurpose Exercise real staff purchase search, exact coverage recovery, source limits and return context against local D1. */
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { StandardRPCJsonSerializer, StandardRPCSerializer } from "@orpc/client/standard";
import { assertAccessibility } from "../../../../tools/accessibility/axe.ts";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { adminBillingBrowserContract } from "@xsaas/saas-server/contracts/browser/admin-billing.ts";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { browserRpcSerialization } from "@xsaas/saas-server/contracts/browser-rpc-serialization.ts";
import { billingRetrySchema } from "@xsaas/saas-server/modules/billing/schemas/billing-admin.schema.ts";
import type { PaymentFact, Purchase } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import type { GrantEffect } from "@xsaas/saas-server/modules/billing/fulfillment/contracts.ts";
import { selectPaymentGrants } from "@xsaas/saas-server/modules/billing/fulfillment/selector.ts";
import { targetFields } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { DEFAULT_LOCALE } from "../../config/i18n/config";
import { localizeHref } from "@xsaas/i18n/routing/localize-href.ts";
import { DEFAULT_MESSAGES, createVerifiedUserInLocalD1, SEEDED_USER_PASSWORD } from "./auth-helpers";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { clickHydratedLocator, fillHydratedField as fill } from "./app-frame";

const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
const timeout = scaleE2ETimeout(10_000);
const copy = DEFAULT_MESSAGES.Client.Admin.Billing.CommerceConsole;
const auth = DEFAULT_MESSAGES.Client.Auth;
const t = await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Admin.Billing.CommerceConsole" });
const registry = getCatalogRegistry();
const codec = new StandardRPCSerializer(new StandardRPCJsonSerializer(browserRpcSerialization));
const product = registry.document.products.find((entry) => entry.kind === "subscription" && entry.packages.length > 0 && entry.packages.every((ref) => registry.getPackage(ref).effects.every((effect) => {
  const definition = effect.kind === "credit_grant" ? registry.getWallet(effect.wallet) : registry.getEntitlement(effect.entitlement);
  return definition.scope.kind === "workspace";
})));
let browser: Browser;
let context: BrowserContext | undefined;
let storageState: Awaited<ReturnType<BrowserContext["storageState"]>> | undefined;
let email: string;

beforeAll(async () => {
  email = `commerce-console-${crypto.randomUUID()}@example.test`;
  await createVerifiedUserInLocalD1({ email, role: "admin", idPrefix: "usr_commerce_console" });
  browser = await chromium.launch({ headless: true });
  // The real session read provisions the verified account's personal workspace.
  await signedInPage("/dashboard");
  if (!await readOwnedWorkspace()) {
    throw new Error("Expected sign-in to provision the administrator's personal workspace");
  }
  await context?.close();
  context = undefined;
});
afterEach(async () => {
  await context?.close();
  context = undefined;
});
afterAll(async () => {
  await browser?.close();
});

test.skipIf(!product)("finds a paid purchase by email, follows exact coverage, replays a lost retry reply and returns with its cursor", async () => {
  const fixture = await seedPurchase();
  const page = await signedInPage("/admin/billing/purchases?limit=1");
  const actorEmail = page.getByLabel(copy.actorEmail, { exact: true });
  await actorEmail.waitFor({ state: "visible", timeout });
  await fill({ field: actorEmail, value: email });
  await page.getByRole("button", { name: copy.search, exact: true }).click();
  await page.waitForURL((url) => url.searchParams.get("actorEmail") === email, { timeout });
  await page.getByRole("button", { name: fixture.purchase.id, exact: true }).waitFor({ state: "visible", timeout });
  await page.setViewportSize({ width: 1440, height: 900 });
  const firstRecord = await page.getByRole("button", { name: fixture.purchase.id, exact: true }).boundingBox();
  if (!firstRecord) {
    throw new Error("Expected a visible purchase record");
  }
  expect(firstRecord.y + firstRecord.height).toBeLessThan(900);
  const createdAt = await page.getByRole("row").filter({ has: page.getByRole("button", { name: fixture.purchase.id, exact: true }) }).locator("time").boundingBox();
  if (!createdAt) {
    throw new Error("Expected the purchase date to stay in the result row");
  }
  expect(createdAt.x + createdAt.width).toBeLessThanOrEqual(1440);
  await assertAccessibility({ page, label: "billing-purchase-collection" });
  await page.screenshot({ path: "tmp/e2e/admin-density-purchases-desktop.png" });
  const firstWindow = new URL(page.url()).searchParams;
  await page.getByRole("link", { name: copy.nextPage, exact: true }).click();
  await page.getByRole("button", { name: fixture.secondId, exact: true }).waitFor({ state: "visible", timeout });
  expect(new URL(page.url()).searchParams.get("from")).toBe(firstWindow.get("from"));
  await page.getByRole("link", { name: copy.firstPage, exact: true }).click();
  const recordTrigger = page.getByRole("button", { name: fixture.purchase.id, exact: true });
  await recordTrigger.press("Enter");
  const summary = page.getByRole("dialog", { name: copy.recordDetails, exact: true });
  await summary.getByText(copy.fixedPrice, { exact: true }).waitFor({ state: "visible", timeout });
  expect(await summary.locator("pre").count()).toBe(0);
  await assertAccessibility({ page, label: "billing-purchase-record-dialog" });
  await page.screenshot({ path: "tmp/e2e/admin-density-purchase-dialog.png" });
  await expect.poll(() => summary.evaluate((element) => element.contains(document.activeElement)), { timeout }).toBe(true);
  await page.keyboard.press("Escape");
  await summary.waitFor({ state: "hidden", timeout });
  await expect.poll(() => recordTrigger.evaluate((element) => element === document.activeElement), { timeout }).toBe(true);
  await recordTrigger.click();
  await summary.getByRole("link", { name: copy.openInvestigation, exact: true }).click();
  await page.getByRole("heading", { name: copy.purchaseDetail, exact: true }).waitFor({ state: "visible", timeout });
  const factRow = page.getByRole("row").filter({ hasText: fixture.factId });
  await factRow.getByRole("link", { name: copy.inspectEffects, exact: true }).click();
  await page.waitForURL((url) => url.searchParams.get("paymentFactId") === fixture.factId, { timeout });
  const purchaseUrl = new URL(page.url());
  await page.getByRole("button", { name: fixture.fulfillmentId, exact: true }).click();
  const investigation = page.getByRole("dialog").getByRole("link", { name: copy.openInvestigation, exact: true });
  const returnTo = `${purchaseUrl.pathname}${purchaseUrl.search}`;
  const investigationHref = localizeHref({
    href: `/admin/billing/fulfillments/${encodeURIComponent(fixture.fulfillmentId)}?${new URLSearchParams({ returnTo })}`,
    locale: DEFAULT_LOCALE,
  });
  await expect.poll(() => investigation.getAttribute("href"), { timeout }).toBe(investigationHref);
  await investigation.click();
  await page.getByRole("heading", { name: copy.fulfillmentDetail, exact: true }).waitFor({ state: "visible", timeout });
  expect(new URL(page.url()).pathname).toBe(new URL(investigationHref, baseUrl).pathname);
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe(returnTo);
  await page.getByRole("code").filter({ hasText: /^console_recovery_fixture$/ }).waitFor({ state: "visible", timeout });
  const retry = page.getByRole("form", { name: copy.retry, exact: true });
  await fill({ field: retry.getByLabel(copy.reason, { exact: true }), value: "Investigated original paid coverage" });
  const requestKey = await retry.getByLabel(copy.requestKey, { exact: true }).inputValue();
  const operationId = adminBillingBrowserContract.retryCommerceFulfillment["~orpc"].route.operationId;
  if (!operationId) {
    throw new Error("Expected the canonical fulfillment retry operation identity");
  }
  const retryUrl = new URL(`${BROWSER_RPC_BASE_PATH}/${operationId}`, baseUrl).href;
  const originalCommand = { workspaceId: fixture.purchase.target.workspaceId, fulfillmentId: fixture.fulfillmentId, reason: "Investigated original paid coverage", requestKey };
  let dropped = false;
  let posts = 0;
  await page.route(retryUrl, async (route) => {
    const request = route.request();
    if (request.method() !== "POST" || request.url() !== retryUrl || request.resourceType() !== "fetch" || request.frame() !== page.mainFrame()) {
      await route.continue();
      return;
    }
    posts++;
    expect(billingRetrySchema.parse(codec.deserialize(request.postDataJSON()))).toEqual(originalCommand);
    if (posts > 1) {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]?.split(";")[0]).toBe("application/json");
    const result: unknown = codec.deserialize(await response.json());
    expect(result).toMatchObject({ id: fixture.fulfillmentId, workspaceId: fixture.purchase.target.workspaceId, status: "succeeded" });
    await expect.poll(() => queryLocalD1({ sql: `select status from billing_fulfillment where id=${sqlStringLiteral(fixture.fulfillmentId)}` }), { timeout }).toBe("succeeded");
    dropped = true;
    await route.abort("failed");
  });
  await retry.getByRole("button", { name: copy.retry, exact: true }).click();
  await expect.poll(() => queryLocalD1({ sql: `select status from billing_fulfillment where id=${sqlStringLiteral(fixture.fulfillmentId)}` }), { timeout }).toBe("succeeded");
  await expect.poll(() => dropped, { timeout }).toBe(true);
  expect(dropped).toBe(true);
  expect(await retry.getByLabel(copy.requestKey, { exact: true }).inputValue()).toBe(requestKey);
  await expect.poll(() => retry.getByRole("button", { name: copy.replayRequest, exact: true }).isEnabled(), { timeout }).toBe(true);
  expect(posts).toBe(1);
  await retry.getByRole("button", { name: copy.replayRequest, exact: true }).click();
  await expect.poll(() => retry.count(), { timeout }).toBe(0);
  expect(posts).toBe(2);
  expect(await queryLocalD1({ sql: `select count(*) from billing_fulfillment_attempt where fulfillmentId=${sqlStringLiteral(fixture.fulfillmentId)} and requestKey=${sqlStringLiteral(requestKey)}` })).toBe("1");
  expect(await queryLocalD1({ sql: `select count(*) from billing_grant where sourceKey=${sqlStringLiteral(fixture.effect.key)}` })).toBe("1");
  await page.getByRole("link", { name: copy.backToResults, exact: true }).click();
  await page.waitForURL((url) => url.pathname === purchaseUrl.pathname && url.search === purchaseUrl.search, { timeout });
  const collectionReturnTo = purchaseUrl.searchParams.get("returnTo");
  if (!collectionReturnTo) {
    throw new Error("Expected the original filtered collection return context");
  }
  const collectionReturn = page.getByRole("link", { name: copy.backToResults, exact: true });
  await expect.poll(() => collectionReturn.getAttribute("href"), { timeout }).toBe(localizeHref({ href: collectionReturnTo, locale: DEFAULT_LOCALE }));
  await collectionReturn.click();
  await page.waitForURL((url) => url.pathname.endsWith("/admin/billing/purchases") && url.searchParams.get("actorEmail") === email && url.searchParams.get("limit") === "1", { timeout });
}, scaleE2ETimeout(90_000));

test.skipIf(!product)("searches qualified provider IDs and retains native versus unverified legacy subscription sources on mobile", async () => {
  const fixture = await seedPurchase();
  const query = new URLSearchParams({ accountId: fixture.purchase.binding.accountId, mode: fixture.purchase.binding.mode, providerKind: "invoice", providerId: fixture.invoiceId });
  const page = await signedInPage(`/admin/billing/purchases?${query}`);
  await page.getByRole("button", { name: fixture.purchase.id, exact: true }).waitFor({ state: "visible", timeout });
  await clickHydratedLocator(page.getByRole("button", { name: copy.queryDetails, exact: true }));
  await page.getByText(copy.purchasesHelp, { exact: true }).waitFor({ state: "visible", timeout });
  await page.keyboard.press("Escape");
  await queryLocalD1({ sql: `update team set stripeSubscriptionId=${sqlStringLiteral(fixture.purchase.subscriptionId!)}, stripeCustomerId=${sqlStringLiteral(fixture.purchase.customerId!)}, subscriptionStatus='active' where id=${sqlStringLiteral(fixture.purchase.target.workspaceId)}` });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${baseUrl}/admin/billing/subscriptions?${new URLSearchParams({ subscriptionId: fixture.purchase.subscriptionId! })}`);
  await page.getByText(copy.native, { exact: true }).waitFor({ state: "visible", timeout });
  await page.getByText(copy.legacy, { exact: true }).waitFor({ state: "visible", timeout });
  await clickHydratedLocator(page.getByRole("button", { name: copy.queryDetails, exact: true }));
  await page.getByText(copy.incomplete, { exact: true }).waitFor({ state: "visible", timeout });
  await page.keyboard.press("Escape");
  const legacy = page.getByRole("row").filter({ has: page.getByText(copy.legacy, { exact: true }) });
  await clickHydratedLocator(legacy.getByRole("button", { name: fixture.purchase.subscriptionId!, exact: true }));
  await page.getByRole("dialog").getByText(copy.scopeUnknown, { exact: true }).waitFor({ state: "visible", timeout });
  await page.getByRole("dialog").getByRole("button", { name: copy.close, exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden", timeout });
  const firstRecord = await page.getByRole("button", { name: fixture.purchase.subscriptionId!, exact: true }).first().boundingBox();
  if (!firstRecord) {
    throw new Error("Expected a visible subscription record");
  }
  expect(firstRecord.y + firstRecord.height).toBeLessThan(844);
  for (const source of [copy.native, copy.legacy]) {
    const sourceBox = await page.getByText(source, { exact: true }).boundingBox();
    if (!sourceBox) {
      throw new Error("Expected a readable subscription source beside its record");
    }
    expect(sourceBox.x + sourceBox.width).toBeLessThanOrEqual(390);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await assertAccessibility({ page, label: "billing-subscription-collection-mobile" });
  await page.screenshot({ path: "tmp/e2e/admin-density-subscriptions-mobile.png" });
  await page.getByRole("link", { name: fixture.purchase.id, exact: true }).click();
  await page.getByRole("link", { name: copy.backToResults, exact: true }).click();
  await page.waitForURL((url) => url.pathname.endsWith("/admin/billing/subscriptions") && url.searchParams.get("subscriptionId") === fixture.purchase.subscriptionId, { timeout });
}, scaleE2ETimeout(60_000));

test("distinguishes rejected filters from an empty search and keeps external return URLs inside the console", async () => {
  const page = await signedInPage("/admin/billing/purchases?from=invalid&until=invalid");
  await page.getByText(copy.invalidFilters, { exact: true }).waitFor({ state: "visible", timeout });
  await page.goto(`${baseUrl}/admin/billing/purchases?purchaseId=missing-${crypto.randomUUID()}`);
  await page.getByText(copy.empty, { exact: true }).waitFor({ state: "visible", timeout });
  if (product) {
    const fixture = await seedPurchase();
    await page.goto(`${baseUrl}/admin/billing/purchases/${encodeURIComponent(fixture.purchase.id)}?returnTo=https%3A%2F%2Fexample.invalid`);
    const href = await page.getByRole("link", { name: copy.backToResults, exact: true }).getAttribute("href");
    expect(new URL(href!, baseUrl).pathname).toMatch(/\/admin\/billing\/purchases$/);
  }
});

test.skipIf(!product)("keeps a future paid-coverage effect as a plan and exposes no premature retry or grant", async () => {
  const fixture = await seedPurchase({ future: true });
  const page = await signedInPage(`/admin/billing/fulfillments/${encodeURIComponent(fixture.fulfillmentId)}`);
  await page.getByText(t("phaseValue", { value: "future" }), { exact: true }).waitFor({ state: "visible", timeout });
  await page.getByText(copy.noGrant, { exact: true }).waitFor({ state: "visible", timeout });
  expect(await page.getByRole("form", { name: copy.retry, exact: true }).count()).toBe(0);
  expect(await queryLocalD1({ sql: `select count(*) from billing_grant where sourceKey=${sqlStringLiteral(fixture.effect.key)}` })).toBe("0");
});

async function seedPurchase({ future = false }: { future?: boolean } = {}) {
  if (!product) {
    throw new Error("This flow requires a workspace subscription definition");
  }
  const [workspaceId, actorId] = (await readOwnedWorkspace()).split("|");
  if (!workspaceId || !actorId) {
    throw new Error("Expected the test administrator's own workspace");
  }
  const now = Date.now();
  const token = crypto.randomUUID();
  const purchase: Purchase = {
    id: `bp_console_${token}`, target: { workspaceId }, productRef: { id: product.id, revision: product.revision },
    binding: { provider: "stripe", accountId: `acct_console_${token}`, mode: "test", productRef: { id: product.id, revision: product.revision }, productId: `prod_${token}`, priceId: `price_${token}`, verifiedPrice: product.price },
    quantity: 1, actorId, requestKey: `checkout_${token}`, createdAt: now - 1000, status: "paid", checkoutSessionId: `cs_${token}`, checkoutUrl: null,
    customerId: `cus_${token}`, subscriptionId: `sub_${token}`, subscriptionItemId: `si_${token}`, cancelAt: null,
  };
  const coverageStart = future ? now + 86_400_000 : now - 3_600_000;
  const fact: PaymentFact = { ...purchase.binding, customerId: purchase.customerId!, subscriptionId: purchase.subscriptionId!, subscriptionItemId: purchase.subscriptionItemId!,
    eventId: `evt_${token}`, objectId: `in_${token}`, invoiceId: `in_${token}`, coverageKey: `coverage_${token}`, quantity: 1, status: "paid", coverageStart, coverageEnd: coverageStart + 2_592_000_000, anchor: coverageStart, occurredAt: now - 900 };
  const effects = selectPaymentGrants({ purchase, fact, registry });
  const effect = effects[0];
  if (!effect) {
    throw new Error("Expected the selected definition to produce an actual paid effect");
  }
  const secondId = `${purchase.id}_older`;
  for (const entry of [purchase, { ...purchase, id: secondId, requestKey: `${purchase.requestKey}_older`, checkoutSessionId: `${purchase.checkoutSessionId}_older`, subscriptionId: `${purchase.subscriptionId}_older`, createdAt: now - 2000 }]) {
    await insertFixture({ table: "billing_purchase", values: { ...targetFields(entry.target), id: entry.id, actorId, reason: "local_browser_fixture", requestKey: entry.requestKey, requestPayload: "{}", productId: product.id, productRevision: product.revision, bindingSnapshot: JSON.stringify(entry.binding), quantity: 1, provider: "stripe", accountId: entry.binding.accountId, providerMode: "test", status: "paid", checkoutSessionId: entry.checkoutSessionId, customerId: entry.customerId, subscriptionId: entry.subscriptionId, subscriptionItemId: entry.subscriptionItemId, createdAt: entry.createdAt, updatedAt: now } });
  }
  const factId = `bpf_console_${token}`;
  await insertFixture({ table: "billing_payment_fact", values: { id: factId, purchaseId: purchase.id, provider: "stripe", accountId: fact.accountId, providerMode: "test", eventId: fact.eventId, objectId: fact.objectId, coverageKey: fact.coverageKey, status: fact.status, coverageStart: fact.coverageStart, coverageEnd: fact.coverageEnd, anchor: fact.anchor, occurredAt: fact.occurredAt, fact: JSON.stringify(fact), processedAt: now - 800, createdAt: now - 850 } });
  const fulfillmentId = `bf_console_${token}`;
  for (const [index, planned] of effects.entries()) {
    await insertEffect({ effect: planned, id: index === 0 ? fulfillmentId : `${fulfillmentId}_${index}`, now, status: future ? "scheduled" : "blocked" });
  }
  return { purchase, factId, invoiceId: fact.invoiceId!, fulfillmentId, effect, secondId };
}

async function insertEffect({ effect, id, now, status }: { effect: GrantEffect; id: string; now: number; status: "blocked" | "scheduled" }) {
  await insertFixture({ table: "billing_fulfillment", values: { ...targetFields(effect.target), id, effectKey: effect.key, sourceKind: effect.sourceKind, sourceId: effect.sourceId, effectSnapshot: JSON.stringify(effect), packageId: effect.packageRef.id, packageRevision: effect.packageRef.revision, effectId: effect.effect.id, dueAt: effect.startsAt, expiresAt: effect.expiresAt, status, code: status === "blocked" ? "console_recovery_fixture" : null, createdAt: now - 700, updatedAt: now - 700 } });
}

async function insertFixture({ table, values }: { table: string; values: Record<string, string | number | null> }) {
  const columns = Object.keys(values);
  await queryLocalD1({ sql: `insert into ${table} (${columns.join(",")}) values (${columns.map((key) => values[key] === null ? "null" : typeof values[key] === "number" ? String(values[key]) : sqlStringLiteral(String(values[key]))).join(",")})` });
}

async function signedInPage(path: string): Promise<Page> {
  context = await browser.newContext({ storageState });
  const page = await context.newPage();
  const target = new URL(path, baseUrl);
  if (storageState) {
    await page.goto(target.toString());
    await page.waitForURL((url) => url.pathname === target.pathname && url.search === target.search, { timeout });
    return page;
  }
  await page.goto(`${baseUrl}/sign-in?redirect=${encodeURIComponent(path)}`);
  await fill({ field: page.getByPlaceholder(auth.Common.emailPlaceholder), value: email });
  await fill({ field: page.getByPlaceholder(auth.Common.passwordPlaceholder), value: SEEDED_USER_PASSWORD });
  const submit = page.getByRole("button", { name: auth.SignIn.signInWithPassword, exact: true });
  await clickHydratedLocator(submit);
  await page.waitForURL((url) => url.pathname === target.pathname, { timeout });
  storageState = await context.storageState();
  return page;
}

async function readOwnedWorkspace() {
  return queryLocalD1({ sql: `select t.id, u.id from user u join team t on t.personalOwnerId=u.id join team_membership m on m.teamId=t.id and m.userId=u.id where u.email=${sqlStringLiteral(email)} and m.isActive=1 limit 1` });
}
