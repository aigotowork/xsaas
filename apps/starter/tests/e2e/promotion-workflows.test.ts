/** @aiPurpose Verify real operator-to-customer Promotion journeys with independent original-source D1 evidence. */
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { chromium, type Browser, type BrowserContext, type Page, type Request, type Response as BrowserResponse } from "playwright";
import { NAME_MIN_LENGTH, SESSION_COOKIE_NAME } from "../../config/constants";
import { DEFAULT_LOCALE } from "../../config/i18n/config";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import type { PromotionConditions } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { promotionUtcInputValue } from "@xsaas/saas-server/modules/administration/promotion/forms.ts";
import { PASSWORD_MIN_LENGTH } from "@xsaas/saas-server/modules/identity/schemas/authentication/password.schema.ts";
import { StandardRPCJsonSerializer, StandardRPCSerializer } from "@orpc/client/standard";
import { browserRpcSerialization } from "@xsaas/saas-server/contracts/browser-rpc-serialization.ts";
import { promotionContract } from "@xsaas/saas-server/contracts/public/promotion.ts";
import { promotionReceiptResultSchema } from "@xsaas/saas-server/modules/api/schemas/promotion.schema.ts";
import { promotionCustomerRedemptionSchema } from "@xsaas/saas-server/modules/promotion/schemas/promotion-customer.ts";
import { clickAppRole, clickHydratedLocator, expectNoAppToast, fillAppPlaceholder, getAppCookie, getAppCurrentPathname, getAppRequestUrls, loadAppFrame } from "./app-frame";
import { AUTH_COPY, DEFAULT_MESSAGES, signInWithPassword } from "./auth-helpers";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral, waitForLocalEmailUrl } from "./local-wrangler-state";
import { createPromotionBrowserActor, createPromotionViaUi, deliverPromotionViaUi, endPromotionViaUi, expectPromotionCreditEvidence, closePromotionDrawer, fillPromotionField, openPromotionPath, readPromotionFormDiagnostics, type BrowserPromotionCampaign, type PromotionBrowserActor } from "./promotion-workflow-helpers";
import { billingPlatformContract } from "@xsaas/saas-server/contracts/public/billing-platform.ts";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { seedPromotionOrderFacts } from "./promotion-order-fixture";

const timeout = scaleE2ETimeout(12_000);
const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
const admissionsMode = getE2ERuntimeEnv().FEATURE_PROMOTION_ADMISSIONS_ENABLED;
const admin = DEFAULT_MESSAGES.Client.Promotion.Admin;
const customer = DEFAULT_MESSAGES.Client.Promotion.Customer;
const billingCopy = DEFAULT_MESSAGES.Client.BillingPlatform;
const customerT = await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Promotion.Customer" });
const quantity = 3;
const occurrences = 7;
const SIGNUP_DIAGNOSTICS = { maximumPaths: 6, maximumPathLength: 200 };
const REGISTRATION_WINDOW_MS = 120_000;
const UTC_INPUT_MINUTE_MS = 60_000;
const registry = getCatalogRegistry();
const gift = registry.document.packages.find((entry) => entry.effects.length === 1 && entry.effects[0]?.kind === "credit_grant"
  && entry.effects[0].eligibility === "explicit_grant" && entry.effects[0].schedule.kind === "payment_once" && entry.effects[0].expiry.kind === "after_days"
  && registry.getWallet(entry.effects[0].wallet).scope.kind === "workspace"
  && registry.getWallet(entry.effects[0].wallet).unit.maximum >= entry.effects[0].amount * quantity);
const giftEffect = gift?.effects[0];
const credit = giftEffect?.kind === "credit_grant" ? giftEffect : null;
const orderProduct = registry.document.products.find((product) => product.kind === "subscription" && product.price.amountMinor >= 4);
let browser: Browser;
let contexts: BrowserContext[] = [];
let campaigns: { page: Page; campaign: BrowserPromotionCampaign }[] = [];
let pageErrors: string[] = [];

beforeAll(async () => {
  browser = await chromium.launch({ headless: true });
});
afterEach(async () => {
  try {
    for (const owned of campaigns) {
      await endPromotionViaUi(owned);
    }
    if (pageErrors.length > 0) {
      throw new Error(`promotion_browser_page_errors: ${pageErrors.join("\n")}`);
    }
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
    contexts = [];
    campaigns = [];
    pageErrors = [];
  }
});
afterAll(async () => {
  await browser?.close();
});

test.skipIf(!gift || !credit || admissionsMode !== "true")("PB-REDEEM-01: configures and publishes in admin UI, replays a lost customer reply, then proves original credits", async () => {
  const operator = await actor("admin");
  const buyer = await actor("user");
  const registeredAt = Number(await queryLocalD1({ sql: `SELECT createdAt FROM user WHERE id=${sqlStringLiteral(buyer.userId)}` })) * 1000;
  const conditions = { registeredAfter: registeredAt - REGISTRATION_WINDOW_MS, registeredBefore: registeredAt + REGISTRATION_WINDOW_MS };
  const campaign = await campaignFor({ operator, kind: "redeem_package", conditions });
  const releasedConditions = await queryLocalD1({ sql: `SELECT json_extract(terms,'$.rules[0].conditions')
    FROM promotion_campaign_revision WHERE campaignId=${sqlStringLiteral(campaign.campaignId)} AND revision=1` });
  expect(JSON.parse(releasedConditions)).toMatchObject({
    registeredAfter: Math.floor(conditions.registeredAfter / UTC_INPUT_MINUTE_MS) * UTC_INPUT_MINUTE_MS,
    registeredBefore: Math.floor(conditions.registeredBefore / UTC_INPUT_MINUTE_MS) * UTC_INPUT_MINUTE_MS,
  });
  const code = await generateCode({ page: operator.page, campaign });
  await openPromotionPath({ page: buyer.page, pathname: "/dashboard/promotions" });
  await fillPromotionField({ scope: buyer.page, label: customer.redemptionCode, value: code });
  const operation = promotionContract.redeemMyPromotionCode["~orpc"];
  const inputSchema = operation.inputSchema;
  if (!operation.route.operationId || !inputSchema) {
    throw new Error("promotion_redemption_native_contract_missing");
  }
  const redemptionUrl = new URL(`${BROWSER_RPC_BASE_PATH}/${operation.route.operationId}`, buyer.page.url()).href;
  const codec = new StandardRPCSerializer(new StandardRPCJsonSerializer(browserRpcSerialization));
  let dropped = false;
  let submissions = 0;
  let originalRequestKey = "";
  let originalRewardId = "";
  let callbackError: unknown;
  let callbackFailed = false;
  let signalCallbackFailure!: () => void;
  const callbackFailure = new Promise<void>((resolve) => { signalCallbackFailure = resolve; });
  function isRedemptionRequest(request: Request) {
    return request.method() === "POST" && request.url() === redemptionUrl
      && request.resourceType() === "fetch" && request.frame() === buyer.page.mainFrame();
  }
  await buyer.page.route((url) => url.href === redemptionUrl, async (route) => {
    try {
      const request = route.request();
      if (!isRedemptionRequest(request)) {
        await route.continue();
        return;
      }
      submissions++;
      if (dropped || callbackFailed) {
        await route.abort("failed");
        return;
      }
      const saved: unknown = await buyer.page.evaluate(() => JSON.parse(sessionStorage.getItem("promotion:redemption-draft") ?? "null"));
      const original = promotionCustomerRedemptionSchema.parse(saved);
      expect(original.code).toBe(code);
      const input = inputSchema.parse(codec.deserialize(request.postDataJSON()));
      expect(input).toStrictEqual({ body: original });
      originalRequestKey = original.requestKey;
      const result = await route.fetch({ timeout });
      expect(result.status()).toBe(200);
      expect(result.headers()["content-type"]?.split(";")[0].trim()).toBe("application/json");
      const receipt = promotionReceiptResultSchema.parse(codec.deserialize(await result.json()));
      expect(receipt.ok).toBe(true);
      // A completed HTTP 200 alone does not establish that the original redemption committed.
      const witness = JSON.parse(await queryLocalD1({ sql: `SELECT json_object(
      'claims',COUNT(DISTINCT c.claimId),'rewards',COUNT(DISTINCT r.rewardId),'rewardId',MIN(r.rewardId),
      'original',COUNT(CASE WHEN c.requestKey=${sqlStringLiteral(original.requestKey)} AND k.code=${sqlStringLiteral(code)}
      AND k.campaignId=c.campaignId AND k.ruleKey=c.ruleKey AND c.ruleKey=${sqlStringLiteral(campaign.ruleKey)}
      AND c.sourceKind='redemption' AND c.sourceId=k.codeId||':'||c.requestKey AND c.periodKey='redemption'
      AND c.targetUserId=c.actorUserId AND c.workspaceId=${sqlStringLiteral(buyer.workspaceId)}
      AND r.campaignId=c.campaignId AND r.campaignRevision=c.campaignRevision AND r.ruleKey=c.ruleKey
      AND r.sourceKind=c.sourceKind AND r.sourceId=c.sourceId AND r.targetUserId=c.actorUserId AND r.workspaceId=c.workspaceId
      AND r.packageId=${sqlStringLiteral(gift!.id)} AND r.packageRevision=${gift!.revision} AND r.quantity=${quantity} AND r.occurrence=0
      THEN r.rewardId END)) FROM promotion_claim c
      LEFT JOIN promotion_code k ON k.codeId=c.codeId LEFT JOIN promotion_reward r ON r.claimId=c.claimId
      WHERE c.campaignId=${sqlStringLiteral(campaign.campaignId)} AND c.actorUserId=${sqlStringLiteral(buyer.userId)}` })) as {
          claims: number; rewards: number; original: number; rewardId: string | null;
        };
      expect(witness).toMatchObject({ claims: 1, rewards: 1, original: 1 });
      expect(witness.rewardId).toBeTruthy();
      originalRewardId = witness.rewardId!;
      dropped = true;
      await route.abort("failed");
    } catch (error) {
      if (!callbackFailed) {
        callbackError = error;
        callbackFailed = true;
        signalCallbackFailure();
      }
      // A failed witness never forwards again and cannot escape as an unhandled route rejection.
      await route.abort("failed").catch(() => {});
    }
  });
  let draft: { code: string; requestKey: string } | null = null;
  try {
    await Promise.race([
      (async () => {
        await clickHydratedLocator(buyer.page.getByRole("button", { name: customer.redeem, exact: true }));
        await buyer.page.getByRole("alert").waitFor({ state: "visible", timeout });
      })(),
      callbackFailure.then(() => { throw callbackError; }),
    ]);
    expect(dropped).toBe(true);
    expect(submissions).toBe(1);
    draft = await buyer.page.evaluate(() => JSON.parse(sessionStorage.getItem("promotion:redemption-draft") ?? "null") as { code: string; requestKey: string } | null);
    expect(draft?.code).toBe(code);
    expect(draft?.requestKey).toBeTruthy();
    expect(draft?.requestKey).toBe(originalRequestKey);
    await expect.poll(() => claimCount({ campaignId: campaign.campaignId, userId: buyer.userId }), { timeout }).toBe("1");
    expect(await queryLocalD1({ sql: `SELECT requestKey FROM promotion_claim WHERE campaignId=${sqlStringLiteral(campaign.campaignId)} AND actorUserId=${sqlStringLiteral(buyer.userId)}` })).toBe(draft!.requestKey);
  } finally {
    try {
      await buyer.page.unrouteAll({ behavior: "wait" });
    } finally {
      if (callbackFailed) {
        throw callbackError;
      }
    }
  }
  await buyer.page.reload();
  await fillPromotionField({ scope: buyer.page, label: customer.redemptionCode, value: code });
  const replayRequests: Request[] = [];
  function observeReplay(request: Request) {
    if (isRedemptionRequest(request)) {
      replayRequests.push(request);
    }
  }
  buyer.page.on("request", observeReplay);
  try {
    await clickHydratedLocator(buyer.page.getByRole("button", { name: customer.redeem, exact: true }));
    await buyer.page.getByText(customer.accepted, { exact: true }).waitFor({ state: "visible", timeout });
  } finally {
    buyer.page.off("request", observeReplay);
  }
  expect(replayRequests).toHaveLength(1);
  const replay = inputSchema.parse(codec.deserialize(replayRequests[0].postDataJSON()));
  expect(replay).toStrictEqual({ body: draft });
  expect(await claimCount({ campaignId: campaign.campaignId, userId: buyer.userId })).toBe("1");
  const rewardId = await rewardFor({ campaignId: campaign.campaignId, userId: buyer.userId });
  expect(rewardId).toBe(originalRewardId);
  expect(await queryLocalD1({ sql: `SELECT COUNT(*) FROM promotion_claim c JOIN promotion_reward r ON r.claimId=c.claimId
    WHERE r.rewardId=${sqlStringLiteral(rewardId)} AND c.actorUserId=${sqlStringLiteral(buyer.userId)}
    AND c.targetUserId=c.actorUserId AND r.targetUserId=c.actorUserId AND c.workspaceId=${sqlStringLiteral(buyer.workspaceId)} AND r.workspaceId=c.workspaceId` })).toBe("1");
  await deliverPromotionViaUi({ page: operator.page, campaignId: campaign.campaignId, userId: buyer.userId, rewardId });
  await expectPromotionCreditEvidence({ rewardId, workspaceId: buyer.workspaceId, quantity, amountPerUnit: credit!.amount });
  await buyer.page.reload();
  const row = buyer.page.getByRole("row").filter({ hasText: `${gift!.id}@${gift!.revision}` });
  await row.getByText(customer.states.credited, { exact: true }).waitFor({ state: "visible", timeout });
  await row.getByText(customer.assetExpiry, { exact: true }).waitFor({ state: "visible", timeout });
  await clickHydratedLocator(buyer.page.getByRole("link", { name: customer.viewCreditsAndBenefits, exact: true }));
  await buyer.page.waitForURL((url) => url.pathname === localizedPathname({ pathname: "/dashboard/billing/history", locale: DEFAULT_LOCALE }), { timeout });
  await buyer.page.getByText(`${billingCopy.available}: ${quantity * credit!.amount} · ${billingCopy.reserved}: 0 · ${billingCopy.consumed}: 0`, { exact: true }).waitFor({ state: "visible", timeout });
  expect(await queryLocalD1({ sql: `SELECT COUNT(*) FROM billing_purchase WHERE workspaceId=${sqlStringLiteral(buyer.workspaceId)}` })).toBe("0");
}, scaleE2ETimeout(100_000));

test.skipIf(!gift || admissionsMode !== "false")("PB-REDEEM-01 disabled branch: preserves the center and refuses new claims without Stripe", async () => {
  const operator = await actor("admin");
  const buyer = await actor("user");
  const campaign = await campaignFor({ operator, kind: "redeem_package" });
  const code = await generateCode({ page: operator.page, campaign });
  await openPromotionPath({ page: buyer.page, pathname: "/dashboard/promotions" });
  await fillPromotionField({ scope: buyer.page, label: customer.redemptionCode, value: code });
  await clickHydratedLocator(buyer.page.getByRole("button", { name: customer.redeem, exact: true }));
  await buyer.page.getByRole("alert").filter({ hasText: customer.failures.disabled }).waitFor({ state: "visible", timeout });
  expect(await claimCount({ campaignId: campaign.campaignId, userId: buyer.userId })).toBe("0");
  expect(await queryLocalD1({ sql: `SELECT COUNT(*) FROM promotion_reward WHERE campaignId=${sqlStringLiteral(campaign.campaignId)}` })).toBe("0");
  await buyer.page.getByRole("link", { name: customer.viewCreditsAndBenefits, exact: true }).waitFor({ state: "visible", timeout });
}, scaleE2ETimeout(70_000));

test.skipIf(!gift || admissionsMode !== "true").each([false, true])("PB-CHECKIN-01: one accepted period and next eligibility survive refresh (rolling=%s)", async (rolling) => {
  const operator = await actor("admin");
  const buyer = await actor("user");
  const campaign = await campaignFor({ operator, kind: "check_in", rolling });
  await openPromotionPath({ page: buyer.page, pathname: "/dashboard/promotions" });
  const offer = buyer.page.getByRole("heading", { name: campaign.name, exact: true }).locator("..");
  await clickHydratedLocator(offer.getByRole("button", { name: customer.claim, exact: true }));
  await expect.poll(() => claimCount({ campaignId: campaign.campaignId, userId: buyer.userId }), { timeout }).toBe("1");
  await buyer.page.reload();
  await expect.poll(() => offer.getByRole("button", { name: customer.claim, exact: true }).isDisabled(), { timeout }).toBe(true);
  const detail = offer.locator("..");
  await detail.getByText(customer.lastClaim, { exact: false }).waitFor({ state: "visible", timeout });
  await detail.getByText(customer.nextClaim, { exact: false }).waitFor({ state: "visible", timeout });
  expect(await claimCount({ campaignId: campaign.campaignId, userId: buyer.userId })).toBe("1");
  expect(await queryLocalD1({ sql: `SELECT COUNT(*) FROM promotion_reward WHERE campaignId=${sqlStringLiteral(campaign.campaignId)}` })).toBe("1");
}, scaleE2ETimeout(70_000));

test.skipIf(!gift || !credit || admissionsMode !== "true")("PB-WELCOME-01/02: first verification fixes seven daily promises and explains an independent budget refusal", async () => {
  const operator = await actor("admin");
  const campaign = await campaignFor({ operator, kind: "onboarding", occurrences });
  const exhausted = await campaignFor({ operator, kind: "onboarding", budgetUnits: 0 });
  const email = `promotion-welcome-${crypto.randomUUID()}@example.invalid`;
  const password = "a".repeat(Math.max(PASSWORD_MIN_LENGTH, 24));
  const signUpPath = localizedPathname({ pathname: "/sign-up", locale: DEFAULT_LOCALE });
  await loadAppFrame(`${signUpPath}?redirect=%2Fdashboard`, { waitForNetworkIdle: true });
  expect(await getAppCookie("promotion_referral")).toBeUndefined();
  await fillAppPlaceholder(AUTH_COPY.Common.emailPlaceholder, email);
  await fillAppPlaceholder(AUTH_COPY.SignUp.firstNamePlaceholder, "N".repeat(Math.max(NAME_MIN_LENGTH, 3)));
  await fillAppPlaceholder(AUTH_COPY.SignUp.lastNamePlaceholder, "A".repeat(Math.max(NAME_MIN_LENGTH, 3)));
  await fillAppPlaceholder(AUTH_COPY.Common.passwordPlaceholder, password);
  await clickAppRole("button", AUTH_COPY.SignUp.createAccountWithPassword, { exact: true });
  try {
    await expect.poll(() => getAppCurrentPathname(), { timeout }).toBe(localizedPathname({ pathname: "/verify-email", locale: DEFAULT_LOCALE }));
  } catch (error) {
    const hasSession = await getAppCookie(SESSION_COOKIE_NAME).then(Boolean).catch(() => "unavailable");
    throw new Error(`promotion_welcome_signup_failed: ${JSON.stringify({ pathname: getAppCurrentPathname(), hasSession,
      requestedPaths: getAppRequestUrls().slice(-SIGNUP_DIAGNOSTICS.maximumPaths).map((url) => new URL(url).pathname.slice(0, SIGNUP_DIAGNOSTICS.maximumPathLength)),
    })}`, { cause: error });
  }
  await expectNoAppToast(AUTH_COPY.SignUp.toastCreatingAccount);
  expect(await getAppCookie(SESSION_COOKIE_NAME)).toBeUndefined();
  const userId = await queryLocalD1({ sql: `SELECT id FROM user WHERE email=${sqlStringLiteral(email)}` });
  expect(userId).not.toBe("");
  expect(await queryLocalD1({ sql: `SELECT COUNT(*) FROM auth_session WHERE userId=${sqlStringLiteral(userId)}` })).toBe("0");
  expect(await queryLocalD1({ sql: `SELECT COUNT(*) FROM team WHERE personalOwnerId=${sqlStringLiteral(userId)}` })).toBe("0");
  const context = await browser.newContext();
  contexts.push(context);
  const page = await context.newPage();
  observe(page);
  const verification = await waitForLocalEmailUrl({ email, pathname: "/verify-email" });
  await page.goto(new URL(`${verification.pathname}${verification.search}`, baseUrl).href);
  await page.getByText(AUTH_COPY.VerifyEmail.toastVerifySuccess, { exact: true }).waitFor({ state: "visible", timeout });
  await page.waitForURL((url) => url.pathname === localizedPathname({ pathname: "/dashboard", locale: DEFAULT_LOCALE }), { timeout });
  expect((await context.cookies()).find((cookie) => cookie.name === SESSION_COOKIE_NAME)?.value).toBeTruthy();
  expect(await queryLocalD1({ sql: `SELECT id FROM user WHERE email=${sqlStringLiteral(email)}` })).toBe(userId);
  const workspaceId = await queryLocalD1({ sql: `SELECT id FROM team WHERE personalOwnerId=${sqlStringLiteral(userId)}` });
  expect(workspaceId).not.toBe("");
  const countSql = `SELECT COUNT(*) FROM promotion_reward WHERE campaignId=${sqlStringLiteral(campaign.campaignId)} AND targetUserId=${sqlStringLiteral(userId)}`;
  await expect.poll(() => queryLocalD1({ sql: countSql }), { timeout }).toBe(String(occurrences));
  const rejectedSql = `SELECT rejectionCode FROM promotion_enrollment WHERE campaignId=${sqlStringLiteral(exhausted.campaignId)} AND userId=${sqlStringLiteral(userId)}`;
  await expect.poll(() => queryLocalD1({ sql: rejectedSql }), { timeout }).toBe("budget_exhausted");
  expect(await claimCount({ campaignId: exhausted.campaignId, userId })).toBe("0");
  expect(await queryLocalD1({ sql: `SELECT COALESCE(referrerUserId,'none') FROM promotion_registration WHERE userId=${sqlStringLiteral(userId)}` })).toBe("none");
  expect(await claimCount({ campaignId: campaign.campaignId, userId })).toBe("1");
  expect(await queryLocalD1({ sql: `SELECT COUNT(DISTINCT occurrence)||'|'||(MAX(startsAt)-MIN(startsAt)) FROM promotion_reward WHERE campaignId=${sqlStringLiteral(campaign.campaignId)} AND targetUserId=${sqlStringLiteral(userId)}` })).toBe(`${occurrences}|${(occurrences - 1) * 86_400_000}`);
  const rewardId = await rewardFor({ campaignId: campaign.campaignId, userId });
  await deliverPromotionViaUi({ page: operator.page, campaignId: campaign.campaignId, userId, rewardId });
  await expectPromotionCreditEvidence({ rewardId, workspaceId, quantity, amountPerUnit: credit!.amount });
  await openPromotionPath({ page, pathname: "/dashboard/promotions" });
  await page.getByText(customerT("progress", { succeeded: 1, planned: occurrences }), { exact: true }).waitFor({ state: "visible", timeout });
  await page.getByText(customerT("pendingCount", { count: occurrences - 1 }), { exact: true }).waitFor({ state: "visible", timeout });
  await page.getByText(customer.failures.budget_exhausted, { exact: true }).waitFor({ state: "visible", timeout });
  await signInWithPassword({ email, password });
  await page.reload();
  expect(await queryLocalD1({ sql: countSql })).toBe(String(occurrences));
  expect(await claimCount({ campaignId: campaign.campaignId, userId })).toBe("1");
  expect(await queryLocalD1({ sql: rejectedSql })).toBe("budget_exhausted");
  expect(await claimCount({ campaignId: exhausted.campaignId, userId })).toBe("0");
}, scaleE2ETimeout(110_000));

test("PB-ACCESS-01: independent ordinary accounts retain personal history and cannot enter operations", async () => {
  const buyer = await actor("user");
  const other = await actor("user");
  await openPromotionPath({ page: buyer.page, pathname: "/dashboard/promotions" });
  await buyer.page.getByRole("heading", { name: customer.title, exact: true }).waitFor({ state: "visible", timeout });
  expect(await buyer.page.getByRole("button", { name: admin.newCampaign, exact: true }).count()).toBe(0);
  await openPromotionPath({ page: buyer.page, pathname: "/admin/promotions" });
  await buyer.page.waitForURL((url) => url.pathname === localizedPathname({ pathname: "/", locale: DEFAULT_LOCALE }), { timeout });
  await other.page.goto(new URL(`${localizedPathname({ pathname: "/dashboard/billing/history", locale: DEFAULT_LOCALE })}?workspaceId=${encodeURIComponent(buyer.workspaceId)}`, baseUrl).href);
  await other.page.getByText(billingCopy.noPermission, { exact: true }).waitFor({ state: "visible", timeout });
});

test("PB-DISCOUNT-01: failed context load leaves prepare/create unavailable and stores no operation", async () => {
  const operator = await actor("admin");
  await openPromotionPath({ page: operator.page, pathname: "/admin/promotions" });
  await clickHydratedLocator(operator.page.getByRole("tab", { name: admin.stripe, exact: true }));
  const before = await queryLocalD1({ sql: "SELECT COUNT(*) FROM promotion_discount_resource" });
  const path = localizedPathname({ pathname: "/admin/promotions", locale: DEFAULT_LOCALE });
  await operator.page.route((url) => url.pathname === path, async (route) => {
    if (route.request().method() === "POST") {
      await route.abort("failed");
    } else {
      await route.continue();
    }
  });
  await clickHydratedLocator(operator.page.getByRole("button", { name: admin.newResource, exact: true }));
  const form = operator.page.getByRole("dialog", { name: admin.newResource, exact: true });
  const contextAlert = form.getByRole("alert").locator(".ant-alert-description");
  await contextAlert.waitFor({ state: "visible", timeout });
  expect(await contextAlert.textContent()).toBe(admin.contextUnavailable);
  expect(await form.getByRole("button", { name: admin.prepare, exact: true }).isDisabled()).toBe(true);
  expect(await form.getByRole("button", { name: admin.create, exact: true }).isDisabled()).toBe(true);
  expect(await form.getByLabel(admin.accountId, { exact: true }).count()).toBe(0);
  expect(await queryLocalD1({ sql: "SELECT COUNT(*) FROM promotion_discount_resource" })).toBe(before);
});

test.skipIf(!orderProduct)("PB-ORDER-01: renders expected and each actual payment from persisted synthetic facts, privately", async () => {
  if (!orderProduct) {
    throw new Error("promotion_browser_subscription_fixture_missing");
  }
  const buyer = await actor("user");
  const fixture = await seedPromotionOrderFacts({ userId: buyer.userId, workspaceId: buyer.workspaceId, product: orderProduct });
  const historyResponses: { operation: string; status: number }[] = [];
  const operation = billingPlatformContract.listBillingPurchases["~orpc"].route.operationId;
  function isPurchaseResponse({ response, page }: { response: BrowserResponse; page: Page }) {
    const request = response.request();
    return new URL(response.url()).pathname === `${BROWSER_RPC_BASE_PATH}/${operation}`
      && request.method() === "POST" && request.resourceType() === "fetch" && request.frame() === page.mainFrame();
  }
  const observeHistory = (response: BrowserResponse) => {
    if (isPurchaseResponse({ response, page: buyer.page })) {
      if (historyResponses.length === 8) {
        historyResponses.shift();
      }
      historyResponses.push({ operation: operation ?? "missing", status: response.status() });
    }
  };
  buyer.page.on("response", observeHistory);
  const order = buyer.page.locator("details").filter({ has: buyer.page.getByText(`${orderProduct.id}@${orderProduct.revision} · ${fixture.purchaseId}`, { exact: true }) });
  try {
    const purchases = buyer.page.waitForResponse((response) => isPurchaseResponse({ response, page: buyer.page }), { timeout });
    await Promise.all([
      openPromotionPath({ page: buyer.page, pathname: "/dashboard/billing/history" }),
      purchases.then((response) => expect(response.status(), `Purchase read: ${response.headers()["x-request-id"] ?? "unidentified"}`).toBe(200)),
    ]);
    await clickHydratedLocator(order.locator("summary"));
  } catch (error) {
    const target = order.locator("summary");
    const state = await buyer.page.evaluate(() => ({
      busy: document.querySelectorAll('[aria-busy="true"]').length,
      alerts: document.querySelectorAll('[role="alert"]').length,
      status: document.querySelectorAll('[role="status"]').length,
    })).catch(() => null);
    console.info("[promotion-order-original-state]", JSON.stringify({
      summaryCount: await target.count().catch(() => -1), visible: await target.first().isVisible().catch(() => false),
      historyStateMarkers: state, historyResponses,
    }));
    throw error;
  } finally {
    buyer.page.off("response", observeHistory);
  }
  const initial = order.getByRole("heading", { level: 4, name: fixture.initialPaymentId, exact: true }).locator("..").locator("..");
  const renewal = order.getByRole("heading", { level: 4, name: fixture.renewalPaymentId, exact: true }).locator("..").locator("..");
  const expected = order.getByRole("heading", { level: 3, name: customer.orders.expected, exact: true }).locator("..");
  const formatter = new Intl.NumberFormat(DEFAULT_LOCALE, { style: "currency", currency: fixture.currency });
  const divisor = 10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 0);
  function money(amount: number): string {
    return formatter.format(amount / divisor);
  }
  await expected.getByText(customer.orders.discount, { exact: true }).locator("..").getByText(money(fixture.discountMinor), { exact: true }).waitFor({ state: "visible", timeout });
  await initial.getByText(customer.orders.cash, { exact: true }).locator("..").getByText(money(fixture.initialTotalMinor), { exact: true }).waitFor({ state: "visible", timeout });
  await renewal.getByText(customer.orders.discountState.none, { exact: true }).waitFor({ state: "visible", timeout });
  await renewal.getByText(customer.orders.discount, { exact: true }).locator("..").getByText(money(0), { exact: true }).waitFor({ state: "visible", timeout });
  expect(await order.getByText(money(fixture.initialTotalMinor + fixture.grossMinor), { exact: true }).count()).toBe(0);
  const unknown = buyer.page.locator("details").filter({ has: buyer.page.getByText(`${orderProduct.id}@${orderProduct.revision} · ${fixture.unrecordedPurchaseId}`, { exact: true }) });
  await clickHydratedLocator(unknown.locator("summary"));
  await unknown.getByText(customer.orders.noPayments, { exact: true }).waitFor({ state: "visible", timeout });
  await unknown.getByRole("heading", { level: 3, name: customer.orders.expected, exact: true }).locator("..").getByText(customer.orders.unrecorded, { exact: true }).waitFor({ state: "visible", timeout });
  const body = await buyer.page.locator("body").innerText();
  for (const privateValue of fixture.privateValues) {
    expect(body).not.toContain(privateValue);
  }
  expect(await queryLocalD1({ sql: `SELECT COUNT(DISTINCT paymentId) FROM commerce_payment_snapshot WHERE json_extract(snapshot,'$.purchaseId')=${sqlStringLiteral(fixture.purchaseId)}` })).toBe("2");
  const other = await actor("user");
  const otherPurchases = other.page.waitForResponse((response) => isPurchaseResponse({ response, page: other.page }), { timeout });
  await Promise.all([
    openPromotionPath({ page: other.page, pathname: "/dashboard/billing/history" }),
    otherPurchases.then((response) => expect(response.status()).toBe(200)),
  ]);
  await other.page.getByRole("heading", { name: DEFAULT_MESSAGES.Client.BillingPlatform.title, level: 1, exact: true }).waitFor({ timeout });
  expect(await other.page.getByText(fixture.purchaseId, { exact: false }).count()).toBe(0);
}, scaleE2ETimeout(45_000));

async function actor(role: "admin" | "user"): Promise<PromotionBrowserActor> {
  const result = await createPromotionBrowserActor({ browser, role });
  contexts.push(result.context);
  observe(result.page);
  return result;
}

function observe(page: Page): void {
  page.setDefaultTimeout(timeout);
  page.on("pageerror", (error) => pageErrors.push(error.message));
}

async function campaignFor({ operator, kind, rolling, occurrences: count, conditions, budgetUnits }: {
  operator: PromotionBrowserActor; kind: "redeem_package" | "check_in" | "onboarding"; rolling?: boolean; occurrences?: number;
  conditions?: Pick<PromotionConditions, "registeredAfter" | "registeredBefore">; budgetUnits?: number;
}): Promise<BrowserPromotionCampaign> {
  if (!gift) {
    throw new Error("promotion_browser_explicit_credit_package_missing");
  }
  return createPromotionViaUi({ page: operator.page, packageDefinition: gift, kind, quantity, rolling, occurrences: count, conditions, budgetUnits,
    onPersisted: (campaign) => {
      campaigns.push({ page: operator.page, campaign });
    } });
}

async function generateCode({ page, campaign }: { page: Page; campaign: BrowserPromotionCampaign }): Promise<string> {
  const released = await queryLocalD1({ sql: `SELECT json_object('startsAt',json_extract(r.terms,'$.startsAt'),'endsAt',json_extract(r.terms,'$.endsAt'))
    FROM promotion_campaign_revision r JOIN promotion_campaign c ON c.campaignId=r.campaignId AND c.activeRevision=r.revision
    WHERE c.campaignId=${sqlStringLiteral(campaign.campaignId)}` });
  if (!released) {
    throw new Error("promotion_browser_released_campaign_window_missing");
  }
  const campaignWindow: { startsAt: number; endsAt: number } = JSON.parse(released);
  await clickHydratedLocator(page.getByRole("tab", { name: admin.codes, exact: true }));
  await clickHydratedLocator(page.getByRole("button", { name: admin.newBatch, exact: true }));
  const form = page.getByRole("dialog", { name: admin.newBatch, exact: true });
  await fillPromotionField({ scope: form, label: admin.campaignId, value: campaign.campaignId });
  await fillPromotionField({ scope: form, label: admin.ruleKey, value: campaign.ruleKey });
  await fillPromotionField({ scope: form, label: admin.label, value: `PB-REDEEM-01-${campaign.campaignId}` });
  await fillPromotionField({ scope: form, label: admin.startsUtc, value: promotionUtcInputValue(campaignWindow.startsAt) });
  await fillPromotionField({ scope: form, label: admin.endsUtc, value: promotionUtcInputValue(campaignWindow.endsAt) });
  await clickHydratedLocator(form.getByRole("button", { name: admin.generateCodes, exact: true }));
  try {
    await form.locator("[data-promotion-issuance-receipt]").waitFor({ state: "visible", timeout });
    await closePromotionDrawer({ dialog: form, timeoutMs: timeout });
  } catch (error) {
    const diagnostics = await readPromotionFormDiagnostics(form);
    throw new Error(`promotion_browser_code_batch_not_closed: ${JSON.stringify({ ...diagnostics, releasedWindow: campaignWindow })}`, { cause: error });
  }
  const code = await queryLocalD1({ sql: `SELECT code FROM promotion_code WHERE campaignId=${sqlStringLiteral(campaign.campaignId)}` });
  expect(code).not.toBe("");
  const codesPanel = page.getByRole("tabpanel", { name: admin.codes, exact: true });
  // Copyable cells include the Copy control in their accessible name.
  await codesPanel.getByRole("cell").getByText(code, { exact: true }).waitFor({ state: "visible", timeout });
  return code;
}

function claimCount({ campaignId, userId }: { campaignId: string; userId: string }): Promise<string> {
  return queryLocalD1({ sql: `SELECT COUNT(*) FROM promotion_claim WHERE campaignId=${sqlStringLiteral(campaignId)} AND actorUserId=${sqlStringLiteral(userId)}` });
}

async function rewardFor({ campaignId, userId }: { campaignId: string; userId: string }): Promise<string> {
  const rewardId = await queryLocalD1({ sql: `SELECT rewardId FROM promotion_reward WHERE campaignId=${sqlStringLiteral(campaignId)} AND targetUserId=${sqlStringLiteral(userId)} AND occurrence=0` });
  expect(rewardId).not.toBe("");
  return rewardId;
}
