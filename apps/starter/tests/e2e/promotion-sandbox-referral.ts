/** @aiPurpose Extend the existing Sandbox purchase with native referral signup and original-source refund checkpoints. */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { expect } from "vitest";
import type { Browser, Page } from "playwright";
import * as staffSdk from "../../clients/admin-sdk/src/index";
import * as customerSdk from "../../clients/sdk/src/index";
import { NAME_MIN_LENGTH, SESSION_COOKIE_NAME } from "../../config/constants";
import { DEFAULT_LOCALE } from "../../config/i18n/config";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { apiScopeAction, apiScopeResource } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import type { CampaignTerms } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { shouldDispatchReferralRecovery } from "@xsaas/saas-server/modules/promotion/referral-payments/recovery-read.ts";
import type { ReferralPaymentRecoveryProgress } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";
import type { ReferralPaymentReceipt } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";
import type { TrustedPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/facts/contracts.ts";
import { PASSWORD_MIN_LENGTH } from "@xsaas/saas-server/modules/identity/schemas/authentication/password.schema.ts";
import { looksLikeApiKey } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { hashToken } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { collectReferralSandboxEvidence, assertReferralSandboxCheckpoint, type ReferralSandboxScope, type ReferralSandboxEvidence, type ReferralSandboxQuery, type ReferralSandboxStage } from "@xsaas/tooling/promotion/stripe-sandbox/referral-payments/evidence.ts";
import { prepareSandboxRefund, submitSandboxRefund, verifySandboxRefundEvent, type SandboxRefundReceipt, type SandboxRefundScope } from "@xsaas/tooling/promotion/stripe-sandbox/referral-payments/refunds.ts";
import { clickHydratedLocator, fillHydratedField } from "./app-frame";
import { AUTH_COPY, DEFAULT_MESSAGES } from "./auth-helpers";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral, waitForLocalEmailUrl } from "./local-wrangler-state";
import { createPromotionBrowserActor, endPromotionViaUi, openPromotionPath, type BrowserPromotionCampaign, type PromotionBrowserActor } from "./promotion-workflow-helpers";
import type { PromotionSandboxFixture } from "./promotion-sandbox-fixture";
import type { SandboxPaymentObservation } from "./promotion-sandbox-checkout";

const WAITING_SECONDS = 120;
const CAMPAIGN_WINDOW_MS = 60 * 60 * 1000;
const MONTHLY_PAYMENT_WINDOW_MS = 90 * 86_400 * 1000;
const MAX_NATIVE_RECOVERY_PASSES = 4;
const SANDBOX_KEY_SCOPES = { admin: ["admin:read", "admin:write"], public: ["promotion:read", "api-keys:write"] };
const timeout = scaleE2ETimeout(30_000);
const checkpointTimeout = scaleE2ETimeout(180_000);
const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
const adminCopy = DEFAULT_MESSAGES.Client.Admin.Operations.Api;
const keyCopy = DEFAULT_MESSAGES.Client.Settings.ApiKeys;
const columns = new Map<string, string[]>();

/** These native services remain inactive until the parent applies the separate existing-runner hook. */
export async function createSandboxReferralJourney({ browser, operator, fixture, onCampaign, onOwned }: {
  browser: Browser; operator: PromotionBrowserActor; fixture: PromotionSandboxFixture;
  onCampaign: (campaignId: string) => Promise<void>; onOwned: (setup: SandboxReferralSetup) => void;
}): Promise<SandboxReferralJourney> {
  assertReferralRuntime(fixture);
  const referrer = await createPromotionBrowserActor({ browser });
  const monthly = process.env.PROMOTION_STRIPE_SANDBOX_RENEWAL === "1";
  const windowMs = monthly ? MONTHLY_PAYMENT_WINDOW_MS : CAMPAIGN_WINDOW_MS;
  const keyName = (monthly ? "sandbox-p2-" : "sandbox-p1-") + fixture.runId;
  const setup: SandboxReferralSetup = { operator, referrer, keyName };
  onOwned(setup);
  const adminToken = await createNativeSandboxKey({ page: operator.page, name: keyName, kind: "admin" });
  const staff = staffSdk.createApiClient({ baseUrl, token: adminToken });
  const publicToken = await createNativeSandboxKey({ page: referrer.page, name: keyName, kind: "public" });
  const customer = customerSdk.createApiClient({ baseUrl, token: publicToken });
  const overview = (await customerSdk.getMyPromotionOverview({ client: customer, throwOnError: true })).data;
  const referral = accepted(overview.referral);
  if (!referral.codeActive || !referral.code) {
    throw new Error("sandbox_referral_native_share_code_required");
  }
  const registry = getCatalogRegistry();
  const reward = registry.getPackage({ id: "promotion-reference-credit-unit", revision: 1 });
  const effect = reward.effects[0];
  if (reward.effects.length !== 1 || effect.kind !== "credit_grant" || effect.amount !== 1
    || effect.eligibility !== "explicit_grant" || effect.expiry.kind !== "after_days"
    || effect.schedule.kind !== "payment_once" || registry.getWallet(effect.wallet).scope.kind !== "workspace") {
    throw new Error("sandbox_referral_explicit_expiring_credit_package_required");
  }
  const now = Date.now();
  const ruleKey = "sandbox-referred-cash";
  const terms: CampaignTerms = { name: "Sandbox referral " + fixture.runId, startsAt: now, endsAt: now + windowMs,
    limits: { campaignClaims: 2, userClaims: 2, userPeriodClaims: 2, budgetUnits: fixture.product.amountMinor * 2 },
    rules: [{ key: ruleKey, kind: "referral_payment", conditions: { verifiedOnly: true, personalOnly: true,
      registeredAfter: now, productRefs: [{ id: fixture.product.id, revision: fixture.product.revision }] }, combinesWithReferral: true,
      referralPayment: { firstPayments: 2, paymentWindowSeconds: windowMs / 1000, waitingSeconds: WAITING_SECONDS,
        combinesWithDiscount: true, productRefs: [{ id: fixture.product.id, revision: fixture.product.revision }],
        reward: { kind: "amount_ratio", packageRef: { id: reward.id, revision: reward.revision }, currency: fixture.product.currency,
          quantityNumerator: 1, minorDenominator: 1, maximumQuantity: fixture.product.amountMinor, budgetUnitsPerQuantity: 1 } } }] };
  const campaign = accepted((await staffSdk.adminCreatePromotionCampaign({ client: staff, body: { terms }, throwOnError: true })).data);
  setup.campaign = { campaignId: campaign.campaignId, name: terms.name, ruleKey };
  await onCampaign(campaign.campaignId);
  accepted((await staffSdk.adminPublishPromotionCampaign({ client: staff, path: { campaignId: campaign.campaignId },
    body: { expectedVersion: campaign.draftVersion }, throwOnError: true })).data);
  accepted((await staffSdk.adminSetPromotionCampaignState({ client: staff, path: { campaignId: campaign.campaignId },
    body: { state: "active" }, throwOnError: true })).data);
  const buyer = await registerReferredSandboxBuyer({ browser, referralCode: referral.code });
  const enrollmentSql = "SELECT json_object('enrollmentId',enrollmentId,'campaignRevision',campaignRevision,'targetUserId',targetUserId,'workspaceId',workspaceId,'sourceKind',sourceKind,'rejectionCode',rejectionCode) FROM promotion_enrollment WHERE userId="
    + sqlStringLiteral(buyer.userId) + " AND campaignId=" + sqlStringLiteral(campaign.campaignId) + " AND ruleKey=" + sqlStringLiteral(ruleKey);
  await expect.poll(() => queryLocalD1({ sql: enrollmentSql }), { timeout }).not.toBe("");
  const enrollment = JSON.parse(await queryLocalD1({ sql: enrollmentSql }));
  expect(enrollment).toMatchObject({ campaignRevision: 1, targetUserId: referrer.userId, workspaceId: referrer.workspaceId,
    sourceKind: "payment", rejectionCode: null });
  return { ...setup, buyer, staff, campaignId: campaign.campaignId, ruleKey, enrollmentId: enrollment.enrollmentId, query: querySandboxRows };
}

export async function collectSandboxReferralCheckpoint({ journey, fixture, payment, stage, prior, label }: {
  journey: SandboxReferralJourney; fixture: PromotionSandboxFixture; payment: SandboxPaymentObservation;
  stage: ReferralSandboxStage; prior?: ReferralSandboxEvidence; label?: string;
}): Promise<ReferralSandboxEvidence> {
  assertReferralRuntime(fixture);
  const scope: ReferralSandboxScope = { runId: fixture.runId, accountId: fixture.accountId, mode: "test", purchaseId: payment.purchaseId,
    canonicalPaymentId: payment.paymentId, originalEventId: payment.eventId, buyerUserId: journey.buyer.userId,
    buyerWorkspaceId: journey.buyer.workspaceId, referrerUserId: journey.referrer.userId, referrerWorkspaceId: journey.referrer.workspaceId,
    enrollmentId: journey.enrollmentId, campaignId: journey.campaignId, campaignRevision: 1, ruleKey: journey.ruleKey };
  if (stage === "credited") {
    if (!prior) {
      throw new Error("sandbox_referral_waiting_checkpoint_required");
    }
    const receipt = originalReceipt(prior);
    if (!receipt.originalAward) {
      throw new Error("sandbox_referral_waiting_award_missing");
    }
    const availableAt = receipt.originalAward.availableAt;
    await expect.poll(() => Date.now() >= availableAt, { timeout: checkpointTimeout }).toBe(true);
  }
  let recoveryPasses = 0;
  if (stage === "credited" && prior) {
    recoveryPasses += 1;
    await recoverSandboxReferral(fixture);
    const rewardId = originalReceipt(prior).rewardId;
    if (!rewardId) {
      throw new Error("sandbox_referral_original_reward_required");
    }
    const retried = (await staffSdk.adminRetryPromotionReward({ client: journey.staff, path: { rewardId }, throwOnError: true })).data;
    if (!retried || retried.rewardId !== rewardId || retried.status !== "succeeded") {
      throw new Error("sandbox_referral_original_reward_retry_refused");
    }
  }
  let evidence: ReferralSandboxEvidence | undefined;
  let attemptedProgress: ReferralPaymentRecoveryProgress | undefined;
  await expect.poll(async () => {
    const observed = await collectReferralSandboxEvidence({ scope, query: journey.query, recovery: { now: Date.now() } });
    try {
      assertReferralSandboxCheckpoint({ evidence: observed, stage, prior });
    } catch (error) {
      const progress = observed.recoveryProgress;
      if (progress && recoveryPasses < MAX_NATIVE_RECOVERY_PASSES
        && shouldDispatchReferralRecovery({ progress, previous: attemptedProgress })) {
        attemptedProgress = progress;
        recoveryPasses += 1;
        await recoverSandboxReferral(fixture);
      }
      throw error;
    }
    evidence = observed;
    return true;
  }, { timeout: checkpointTimeout }).toBe(true);
  if (!evidence) {
    throw new Error("sandbox_referral_checkpoint_missing");
  }
  await assertOriginalDelivery({ fixture, eventId: payment.eventId });
  await saveReferralCheckpoint({ fixture, stage: label ?? stage, evidence });
  return evidence;
}

/** Same original payment, real refund event, local signed replay, then unchanged native recovery. */
export async function refundSandboxReferralPayment({ journey, fixture, payment, stage, prior, partial }: {
  journey: SandboxReferralJourney; fixture: PromotionSandboxFixture; payment: SandboxPaymentObservation;
  stage: "partial" | "full"; prior: ReferralSandboxEvidence; partial?: SandboxRefundReceipt;
}): Promise<{ evidence: ReferralSandboxEvidence; refund: SandboxRefundReceipt }> {
  assertReferralRuntime(fixture);
  const originalRows = prior.records.snapshots.filter((row) => row.eventId === payment.eventId);
  if (originalRows.length !== 1) {
    throw new Error("sandbox_referral_original_paid_snapshot_required");
  }
  const snapshot: TrustedPaymentSnapshot = typeof originalRows[0].snapshot === "string"
    ? JSON.parse(originalRows[0].snapshot) : originalRows[0].snapshot as TrustedPaymentSnapshot;
  if (snapshot.completeness !== "complete" || snapshot.state !== "paid" || snapshot.paymentId !== payment.paymentId
    || snapshot.purchaseId !== payment.purchaseId || snapshot.buyerId !== journey.buyer.userId
    || snapshot.target.workspaceId !== journey.buyer.workspaceId || snapshot.taxMinor !== 0 || snapshot.creditMinor !== 0
    || snapshot.eligibleCashMinor === null || snapshot.eligibleCashMinor !== snapshot.cashPaidMinor || !payment.paymentIntentId) {
    throw new Error("sandbox_referral_trusted_original_cash_required");
  }
  const { createStripeSandboxClient } = await import("@xsaas/tooling/promotion/stripe-sandbox/manifest.mjs");
  const stripe = createStripeSandboxClient({ expectedAccountId: fixture.accountId });
  const intent = await stripe.paymentIntents.retrieve(payment.paymentIntentId);
  const chargeId = typeof intent.latest_charge === "string" ? intent.latest_charge : intent.latest_charge?.id;
  if (!chargeId || !snapshot.customerId) {
    throw new Error("sandbox_referral_original_charge_required");
  }
  const scope: SandboxRefundScope = { runId: fixture.runId, accountId: fixture.accountId, mode: "test", purchaseId: payment.purchaseId,
    canonicalPaymentId: payment.paymentId, originalEventId: payment.eventId, checkoutSessionId: payment.checkoutSessionId,
    paymentIntentId: payment.paymentIntentId, chargeId, customerId: snapshot.customerId,
    currency: fixture.product.currency, eligibleCashMinor: snapshot.eligibleCashMinor };
  const commandPath = join(receiptDirectory(), "referral-refund-" + stage + ".command.json");
  await prepareSandboxRefund({ stripe, scope, stage, commandPath, partialRefundId: partial?.refund.id ?? null });
  const refund = await submitSandboxRefund({ stripe, scope, commandPath });
  const cumulative = refund.command.baselineRefundedMinor + refund.command.amount;
  const refundSql = "SELECT eventId FROM billing_payment_fact WHERE purchaseId=" + sqlStringLiteral(payment.purchaseId)
    + " AND accountId=" + sqlStringLiteral(fixture.accountId) + " AND providerMode='test' AND status='refunded'"
    + " AND json_extract(fact,'$.reversal.amountMinor')=" + cumulative + " ORDER BY occurredAt,eventId";
  await expect.poll(() => queryLocalD1({ sql: refundSql }), { timeout: checkpointTimeout }).not.toBe("");
  const eventIds = (await queryLocalD1({ sql: refundSql })).split("\n");
  const originals = [];
  for (const eventId of eventIds) {
    const event = await stripe.events.retrieve(eventId);
    verifySandboxRefundEvent({ event, receipt: refund });
    const delivery = await assertOriginalDelivery({ fixture, eventId });
    originals.push({ event, delivery });
  }
  const checkpoint = stage === "partial" ? "partial_refund" : "full_refund";
  const evidence = await collectSandboxReferralCheckpoint({ journey, fixture, payment, stage: checkpoint, prior });
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret?.startsWith("whsec_")) {
    throw new Error("sandbox_referral_original_listener_secret_required");
  }
  const replays = [];
  for (const { event } of originals) {
    const payload = JSON.stringify(event);
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret });
    const response = await fetch(new URL("/api/stripe/webhook", baseUrl), { method: "POST", redirect: "error",
      headers: { "Content-Type": "application/json", "Stripe-Signature": signature }, body: payload });
    if (!response.ok) {
      throw new Error("sandbox_referral_local_original_replay_failed:" + response.status);
    }
    replays.push({ kind: "locally_signed_original_event_replay", eventId: event.id, status: response.status });
  }
  expect((await submitSandboxRefund({ stripe, scope, commandPath })).refund.id).toBe(refund.refund.id);
  const replayed = await collectSandboxReferralCheckpoint({ journey, fixture, payment, stage: checkpoint, prior: evidence,
    label: checkpoint + "-after-local-replay" });
  await saveReferralCheckpoint({ fixture, stage: checkpoint + "-replayed", evidence: replayed,
    providerEvents: originals, replays, refund });
  return { evidence: replayed, refund };
}

/** End the native campaign before revoking the short-lived credentials; financial rows remain intact. */
export async function endSandboxReferralJourney({ journey }: { journey: SandboxReferralSetup }) {
  const failures: unknown[] = [];
  if (journey.campaign) {
    await endPromotionViaUi({ page: journey.operator.page, campaign: journey.campaign }).catch((error: unknown) => failures.push(error));
  }
  for (const { page, kind, userId } of [{ page: journey.referrer.page, kind: "public" as const, userId: journey.referrer.userId },
    { page: journey.operator.page, kind: "admin" as const, userId: journey.operator.userId }]) {
    await revokeNativeSandboxKey({ page, name: journey.keyName, kind, userId }).catch((error: unknown) => failures.push(error));
  }
  if (failures.length > 0) {
    throw new AggregateError(failures, "sandbox_referral_native_cleanup_incomplete");
  }
}

/** @aiPurpose Revoke one owner-bound original Sandbox credential through its native UI. @aiUsage Share between referral and limits cleanup; absent credentials need no second revoke, while ambiguous ownership is refused. */
export async function revokeNativeSandboxKey({ page, name, kind, userId }: { page: Page; name: string; kind: "admin" | "public"; userId: string }) {
  const ids = (await queryLocalD1({ sql: "SELECT id FROM api_key WHERE userId=" + sqlStringLiteral(userId)
    + " AND name=" + sqlStringLiteral(name) + " AND revokedAt IS NULL" })).split("\n").filter(Boolean);
  if (ids.length === 0) {
    return;
  }
  if (ids.length !== 1) {
    throw new Error("sandbox_referral_owned_credential_ambiguous");
  }
  const id = ids[0];
  await openPromotionPath({ page, pathname: kind === "admin" ? "/admin/api" : "/settings/api-mcp" });
  const copy = kind === "admin" ? adminCopy : keyCopy;
  // The admin name cell includes its key hint; Table's rowKey identifies the original row exactly.
  const row = kind === "admin" ? page.getByRole("row").and(page.locator("[data-row-key=" + JSON.stringify(id) + "]"))
    : page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });
  await clickHydratedLocator(row.getByRole("button", { name: copy.revoke, exact: true }));
  const dialog = page.getByRole("dialog", { name: kind === "admin" ? adminCopy.revokeTitle : keyCopy.revokeConfirmTitle, exact: true });
  if (kind === "admin") {
    await dialog.getByText(name, { exact: true }).waitFor({ state: "visible", timeout });
  }
  await clickHydratedLocator(dialog.getByRole("button", { name: copy.revoke, exact: true }));
  await expect.poll(() => queryLocalD1({ sql: "SELECT COUNT(*) FROM api_key WHERE id=" + sqlStringLiteral(id) + " AND revokedAt IS NULL" }), { timeout }).toBe("0");
  await dialog.waitFor({ state: "hidden", timeout });
}

async function registerReferredSandboxBuyer({ browser, referralCode }: { browser: Browser; referralCode: string }): Promise<PromotionBrowserActor> {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(timeout);
  const email = "promotion-referred-" + crypto.randomUUID() + "@example.invalid";
  await page.goto(new URL("/r/" + encodeURIComponent(referralCode), baseUrl).href);
  await page.waitForURL((url) => url.pathname === localizedPathname({ pathname: "/sign-up", locale: DEFAULT_LOCALE }), { timeout });
  const candidate = (await context.cookies()).find((cookie) => cookie.name === "promotion_referral");
  expect(candidate?.value).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(candidate?.value).not.toBe(referralCode);
  for (const [placeholder, value] of [[AUTH_COPY.Common.emailPlaceholder, email],
    [AUTH_COPY.SignUp.firstNamePlaceholder, "N".repeat(Math.max(NAME_MIN_LENGTH, 3))],
    [AUTH_COPY.SignUp.lastNamePlaceholder, "A".repeat(Math.max(NAME_MIN_LENGTH, 3))],
    [AUTH_COPY.Common.passwordPlaceholder, "a".repeat(Math.max(PASSWORD_MIN_LENGTH, 24))]]) {
    await fillHydratedField({ field: page.getByPlaceholder(placeholder, { exact: true }), value });
  }
  await clickHydratedLocator(page.getByRole("button", { name: AUTH_COPY.SignUp.createAccountWithPassword, exact: true }));
  await page.waitForURL((url) => url.pathname === localizedPathname({ pathname: "/verify-email", locale: DEFAULT_LOCALE }), { timeout });
  expect((await context.cookies()).find((cookie) => cookie.name === SESSION_COOKIE_NAME)).toBeUndefined();
  const userId = await queryLocalD1({ sql: "SELECT id FROM user WHERE email=" + sqlStringLiteral(email) });
  expect(userId).toBeTruthy();
  expect(await queryLocalD1({ sql: "SELECT COUNT(*) FROM team WHERE personalOwnerId=" + sqlStringLiteral(userId) })).toBe("0");
  const verification = await waitForLocalEmailUrl({ email, pathname: "/verify-email" });
  await page.goto(new URL(verification.pathname + verification.search, baseUrl).href);
  await page.getByText(AUTH_COPY.VerifyEmail.toastVerifySuccess, { exact: true }).waitFor({ state: "visible", timeout });
  await page.waitForURL((url) => url.pathname === localizedPathname({ pathname: "/dashboard", locale: DEFAULT_LOCALE }), { timeout });
  expect((await context.cookies()).find((cookie) => cookie.name === SESSION_COOKIE_NAME)).toBeTruthy();
  const workspaceId = await queryLocalD1({ sql: "SELECT id FROM team WHERE personalOwnerId=" + sqlStringLiteral(userId) });
  if (!userId || !workspaceId) {
    throw new Error("sandbox_referral_native_buyer_required");
  }
  return { context, page, email, userId, workspaceId };
}

/** @aiPurpose Issue and verify the journey's exact native staff or customer credential. @aiUsage Use an authenticated owner page; retain only the returned one-time secret and revoke through the native UI. */
export async function createNativeSandboxKey({ page, name, kind }: { page: Page; name: string; kind: "admin" | "public" }) {
  await openPromotionPath({ page, pathname: kind === "admin" ? "/admin/api" : "/settings/api-mcp" });
  await clickHydratedLocator(page.getByRole("button", { name: kind === "admin" ? adminCopy.createTrigger : keyCopy.createButton, exact: true }));
  const dialog = page.getByRole("dialog");
  const nameField = dialog.getByLabel(kind === "admin" ? adminCopy.name : keyCopy.nameLabel, { exact: true });
  await fillHydratedField({ field: nameField, value: name });
  if (kind === "admin") {
    for (const scope of SANDBOX_KEY_SCOPES.admin) {
      const checkbox = dialog.getByRole("checkbox", { name: new RegExp("^" + scope + "(?:\\s|$)") });
      expect(await checkbox.isChecked()).toBe(false);
      // AntD's controlled Group mirrors its value in an effect after the native click returns.
      await clickHydratedLocator(checkbox);
      await expect.poll(() => checkbox.isChecked(), { timeout }).toBe(true);
    }
    expect(await dialog.getByRole("checkbox", { checked: true }).count()).toBe(SANDBOX_KEY_SCOPES.admin.length);
  } else {
    const translate = await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Settings.ApiKeys" });
    const resources: Record<string, string> = DEFAULT_MESSAGES.Client.ApiScopeSummary.resources;
    for (const scope of SANDBOX_KEY_SCOPES.public) {
      const resource = apiScopeResource(scope);
      const name = translate(apiScopeAction(scope) === "read" ? "readResource" : "writeResource", { resource: resources[resource] ?? resource });
      const checkbox = dialog.getByRole("checkbox", { name, exact: true });
      expect(await checkbox.isChecked()).toBe(false);
      await clickHydratedLocator(checkbox);
      await expect.poll(() => checkbox.isChecked(), { timeout }).toBe(true);
    }
    expect(await dialog.getByRole("checkbox", { checked: true }).count()).toBe(SANDBOX_KEY_SCOPES.public.length);
  }
  expect(await nameField.inputValue()).toBe(name);
  await clickHydratedLocator(dialog.getByRole("button", { name: kind === "admin" ? adminCopy.createKey : keyCopy.createButton, exact: true }));
  await dialog.getByText(kind === "admin" ? adminCopy.secretTitle : keyCopy.secretTitle, { exact: true }).waitFor({ state: "visible", timeout });
  const secrets = kind === "admin" ? [await dialog.getByLabel(adminCopy.secretTitle, { exact: true }).innerText()]
    : await dialog.locator("code").allTextContents();
  const delivered = secrets.map((value) => value.trim()).filter(looksLikeApiKey);
  if (delivered.length !== 1) {
    throw new Error("sandbox_referral_native_credential_missing");
  }
  const secret = delivered[0];
  const rows = JSON.parse(await queryLocalD1({ sql: "SELECT json_group_array(json_object('id',id,'name',name,'teamId',teamId,'scopes',json(scopes),'revokedAt',revokedAt)) FROM api_key WHERE keyHash="
    + sqlStringLiteral(await hashToken(secret)) }));
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ name, teamId: null, revokedAt: null });
  expect(rows[0].scopes.toSorted()).toEqual(SANDBOX_KEY_SCOPES[kind].toSorted());
  if (kind === "admin") {
    const result = await staffSdk.adminListPromotionCampaigns({ client: staffSdk.createApiClient({ baseUrl, token: secret }),
      query: { limit: 1 }, throwOnError: true });
    expect(result.response.status).toBe(200);
  } else {
    const result = await customerSdk.getCredential({ client: customerSdk.createApiClient({ baseUrl, token: secret }), throwOnError: true });
    expect(result.data).toMatchObject({ kind: "api-key", audience: "personal", team: null });
    expect(result.data.scopes.toSorted()).toEqual(SANDBOX_KEY_SCOPES.public.toSorted());
  }
  await clickHydratedLocator(dialog.getByRole("button", { name: kind === "admin" ? adminCopy.done : keyCopy.secretDone, exact: true }));
  await dialog.waitFor({ state: "hidden", timeout });
  return secret;
}

async function recoverSandboxReferral(fixture: PromotionSandboxFixture) {
  assertReferralRuntime(fixture);
  if (process.env.PROMOTION_STRIPE_SANDBOX_REFERRAL !== "1") {
    throw new Error("sandbox_referral_activation_required");
  }
  // Miniflare dispatches natively even when no_bundle omits Wrangler's /__scheduled middleware.
  const response = await fetch(new URL("/cdn-cgi/local/scheduled", baseUrl), { redirect: "error" });
  if (response.status !== 200 || (await response.text()) !== "ok") {
    throw new Error("sandbox_referral_native_scheduler_test_seam_unavailable");
  }
}

const querySandboxRows: ReferralSandboxQuery = async ({ sql, params }) => {
  const table = /^SELECT \* FROM ([a-z_]+) WHERE /.exec(sql)?.[1];
  const nativeSelection = sql.startsWith("WITH work AS (") && sql.includes(" AS selected,");
  if ((!table && !nativeSelection) || sql.includes(";") || (sql.match(/\?/g)?.length ?? 0) !== params.length) {
    throw new Error("sandbox_referral_unexpected_collector_query");
  }
  const tableName = table ?? "";
  let names = nativeSelection ? ["selected", "ready"] : columns.get(tableName);
  if (!names) {
    names = JSON.parse(await queryLocalD1({ sql: "SELECT json_group_array(name) FROM pragma_table_info(" + sqlStringLiteral(tableName) + ")" }));
    if (!names?.length || names.some((name) => !/^[a-zA-Z0-9_]+$/.test(name))) {
      throw new Error("sandbox_referral_native_columns_required");
    }
    columns.set(tableName, names);
  }
  const projection = "json_object(" + names.map((name) => sqlStringLiteral(name) + ',"' + name + '"').join(",") + ")";
  let index = 0;
  const selectedSql = nativeSelection ? "SELECT " + projection + " FROM (" + sql + ")" : sql.replace("SELECT *", "SELECT " + projection);
  const statement = selectedSql.replace(/\?/g, () => {
    const value = params[index++];
    if (value === null) {
      return "NULL";
    }
    if (typeof value === "number") {
      if (!Number.isSafeInteger(value)) {
        throw new Error("sandbox_referral_invalid_numeric_parameter");
      }
      return String(value);
    }
    return sqlStringLiteral(value);
  });
  const result = await queryLocalD1({ sql: statement });
  return result ? result.split("\n").map((line) => JSON.parse(line)) : [];
};

export async function assertOriginalDelivery({ fixture, eventId }: { fixture: PromotionSandboxFixture; eventId: string }) {
  const path = process.env.PROMOTION_STRIPE_SANDBOX_LISTENER_EVIDENCE;
  if (!path) {
    throw new Error("sandbox_referral_listener_evidence_required");
  }
  let delivery: { eventId: string; received: true; forwardStatuses: number[] } | undefined;
  await expect.poll(async () => {
    const capture = JSON.parse(await readFile(path + ".live.json", "utf8"));
    if (capture.runId !== fixture.runId || capture.accountId !== fixture.accountId || capture.mode !== "test" || capture.phase !== "active") {
      throw new Error("sandbox_referral_listener_scope_mismatch");
    }
    const received = capture.events.some((event: { id: string }) => event.id === eventId);
    const statuses = capture.forwards.filter((forward: { eventId: string; path: string }) => forward.eventId === eventId
      && forward.path === "/api/stripe/webhook").map((forward: { status: number }) => forward.status);
    if (!received || !statuses.includes(200)) {
      return false;
    }
    delivery = { eventId, received: true, forwardStatuses: statuses };
    return true;
  }, { timeout }).toBe(true);
  return delivery;
}

function assertReferralRuntime(fixture: PromotionSandboxFixture) {
  const origin = new URL(baseUrl);
  if (process.env.PROMOTION_STRIPE_SANDBOX_OPT_IN !== "1" || process.env.PROMOTION_STRIPE_SANDBOX_REFERRAL !== "1"
    || fixture.mode !== "test" || (process.env.PROMOTION_STRIPE_SANDBOX_RENEWAL === "1"
      ? fixture.product.kind !== "subscription" || fixture.product.interval !== "month" : fixture.product.kind !== "one_time")
    || fixture.accountId !== process.env.PROMOTION_STRIPE_SANDBOX_EXPECTED_ACCOUNT
    || !["127.0.0.1", "localhost", "[::1]"].includes(origin.hostname) || origin.protocol !== "http:") {
    throw new Error("sandbox_referral_exact_native_test_runtime_required");
  }
}

function originalReceipt(evidence: ReferralSandboxEvidence): ReferralPaymentReceipt {
  const rows = evidence.records.referralPayments.filter((row) => row.canonicalPaymentId === evidence.scope.canonicalPaymentId
    && row.enrollmentId === evidence.scope.enrollmentId);
  if (rows.length !== 1) {
    throw new Error("sandbox_referral_single_original_receipt_required");
  }
  return typeof rows[0].receipt === "string" ? JSON.parse(rows[0].receipt) : rows[0].receipt as ReferralPaymentReceipt;
}

async function saveReferralCheckpoint({ fixture, stage, evidence, ...detail }: {
  fixture: PromotionSandboxFixture; stage: string; evidence: ReferralSandboxEvidence;
  providerEvents?: unknown; replays?: unknown; refund?: SandboxRefundReceipt;
}) {
  const path = join(receiptDirectory(), "referral-" + stage + ".json");
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify({ schemaVersion: 1, runId: fixture.runId, accountId: fixture.accountId,
    mode: "test", observedAt: Date.now(), stage, evidence, ...detail }, null, 2) + "\n", { mode: 0o600, flag: "wx" });
}

function receiptDirectory() {
  const path = process.env.PROMOTION_STRIPE_SANDBOX_BROWSER_RECEIPT;
  if (!path) {
    throw new Error("sandbox_referral_private_receipt_required");
  }
  return dirname(path);
}

function accepted<Value>(result: { ok: true; value: Value } | { ok: false; error: { code: string } }): Value {
  if (!result.ok) {
    throw new Error("sandbox_referral_native_refusal:" + result.error.code);
  }
  return result.value;
}

export interface SandboxReferralSetup {
  referrer: PromotionBrowserActor; operator: PromotionBrowserActor; keyName: string; campaign?: BrowserPromotionCampaign;
}
export interface SandboxReferralJourney extends SandboxReferralSetup {
  buyer: PromotionBrowserActor; staff: staffSdk.Client;
  campaignId: string; ruleKey: string; enrollmentId: string; query: ReferralSandboxQuery;
}
