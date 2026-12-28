/** @aiPurpose Drive actual staff discount operations without seeding campaigns, resources or admissions. */
import { expect } from "vitest";
import type { Page } from "playwright";
import { DEFAULT_LOCALE } from "../../config/i18n/config";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { checkoutDiscountRevisionId } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";
import { clickHydratedLocator } from "./app-frame";
import { DEFAULT_MESSAGES } from "./auth-helpers";
import { scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { closePromotionDrawer, confirmPromotionAction, fillPromotionField, openPromotionPath, selectPromotionOption, waitForPromotionPreview, type BrowserPromotionCampaign } from "./promotion-workflow-helpers";
import type { PromotionSandboxFixture } from "./promotion-sandbox-fixture";

const timeout = scaleE2ETimeout(25_000);
const copy = DEFAULT_MESSAGES.Client.Promotion.Admin;
const formatAdmin = await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Promotion.Admin" });
const PUBLICATION_DIAGNOSTIC_TIMEOUT_MS = 1000;

/** @aiPurpose Persist an unbound checkout draft through the real preview and save controls. @aiUsage Registers ownership before resource creation so failures remain cleanable. */
export async function createSandboxCampaign({ page, fixture, onPersisted }: { page: Page; fixture: PromotionSandboxFixture; onPersisted: (campaign: BrowserPromotionCampaign) => void }) {
  const campaign = { campaignId: "", name: `PB-SANDBOX-${fixture.runId}-${crypto.randomUUID()}`, ruleKey: "sandbox-discount" };
  await openPromotionPath({ page, pathname: "/admin/promotions" });
  await clickHydratedLocator(page.getByRole("button", { name: copy.newCampaign, exact: true }));
  const editor = page.getByRole("dialog", { name: copy.newCampaign, exact: true });
  await fillPromotionField({ scope: editor, label: copy.name, value: campaign.name });
  await fillPromotionField({ scope: editor, label: copy.startsUtc, value: new Date(Date.now() - 300_000).toISOString().slice(0, 16) });
  await fillPromotionField({ scope: editor, label: copy.endsUtc, value: new Date(Date.now() + 86_400_000).toISOString().slice(0, 16) });
  await fillPromotionField({ scope: editor, label: copy.ruleKey, value: campaign.ruleKey });
  await selectPromotionOption({ page, scope: editor, label: copy.kind, choice: copy.kinds.checkout_discount });
  if (process.env.PROMOTION_STRIPE_SANDBOX_REFERRAL === "1") {
    await clickHydratedLocator(editor.getByRole("switch", { name: copy.combinesWithReferral, exact: true }));
    await expect.poll(() => editor.getByRole("switch", { name: copy.combinesWithReferral, exact: true }).getAttribute("aria-checked"), { timeout }).toBe("true");
  }
  await clickHydratedLocator(editor.getByRole("button", { name: copy.preview, exact: true }));
  await waitForPromotionPreview({ scope: editor, timeoutMs: timeout });
  await clickHydratedLocator(editor.getByRole("button", { name: copy.saveDraft, exact: true }));
  await editor.waitFor({ state: "hidden", timeout });
  const sql = `SELECT campaignId FROM promotion_campaign WHERE json_extract(draft,'$.name')=${sqlStringLiteral(campaign.name)}`;
  await expect.poll(() => queryLocalD1({ sql }), { timeout }).not.toBe("");
  campaign.campaignId = await queryLocalD1({ sql });
  onPersisted(campaign);
  return campaign;
}

/** @aiPurpose Prepare or create one real provider-backed operation from the campaign's contextual form. @aiUsage Coupon prepare performs no provider write; the separate prepared-operation control creates it with the original key. */
export async function storeSandboxResource({ page, campaign, fixture, coupon }: {
  page: Page; campaign: BrowserPromotionCampaign; fixture: PromotionSandboxFixture; coupon?: SandboxResource;
}): Promise<SandboxResource> {
  await openPromotionPath({ page, pathname: "/admin/promotions" });
  const row = page.getByRole("row").filter({ has: page.getByText(campaign.name, { exact: true }) });
  await clickHydratedLocator(row.getByRole("button", { name: copy.edit, exact: true }));
  const editor = page.getByRole("dialog", { name: copy.edit, exact: true });
  await clickHydratedLocator(editor.getByRole("button", { name: copy.newResource, exact: true }));
  const form = page.getByRole("dialog", { name: copy.newResource, exact: true });
  await expect.poll(() => form.getByRole("button", { name: copy.prepare, exact: true }).isEnabled(), { timeout }).toBe(true);
  await form.getByText(fixture.accountId, { exact: true }).waitFor({ state: "visible", timeout });
  await form.getByText(copy.testMode, { exact: true }).waitFor({ state: "visible", timeout });
  if (coupon) {
    await selectPromotionOption({ page, scope: form, label: copy.kind, choice: copy.promotion_code });
    await selectPromotionOption({ page, scope: form, label: copy.parentCoupon, choice: `12.5% · ${coupon.operationId}` });
    await fillPromotionField({ scope: form, label: copy.code, value: `PB${fixture.runId.replace(/-/g, "").slice(0, 20)}${crypto.randomUUID().slice(0, 8)}` });
    await clickHydratedLocator(form.getByRole("button", { name: copy.create, exact: true }));
    await confirmPromotionAction({ page, title: formatAdmin("providerWriteConfirm", { account: fixture.accountId, mode: fixture.mode }) });
  } else {
    await fillPromotionField({ scope: form, label: copy.basisPoints, value: "1250" });
    await selectPromotionOption({ page, scope: form, label: copy.eligibleProducts, choice: fixture.product.name });
    await page.keyboard.press("Escape");
    await fillPromotionField({ scope: form, label: copy.maxRedemptions, value: "10" });
    await fillPromotionField({ scope: form, label: copy.redeemByUtc, value: new Date(Date.now() + 86_400_000).toISOString().slice(0, 16) });
    await clickHydratedLocator(form.getByRole("button", { name: copy.prepare, exact: true }));
  }
  await form.waitFor({ state: "hidden", timeout });
  await closePromotionDrawer({ dialog: editor, timeoutMs: timeout });
  const revisionId = checkoutDiscountRevisionId({ campaignId: campaign.campaignId, revision: 1, ruleKey: campaign.ruleKey });
  const sql = `SELECT operationId FROM promotion_discount_resource WHERE revisionId=${sqlStringLiteral(revisionId)} AND kind=${sqlStringLiteral(coupon ? "promotion_code" : "coupon")}`;
  await expect.poll(() => queryLocalD1({ sql }), { timeout }).not.toBe("");
  return readSandboxResource({ operationId: await queryLocalD1({ sql }) });
}

/** @aiPurpose Read original durable operation identity independently of browser messages. @aiUsage Never reissues a write or synthesizes a provider result. */
export async function readSandboxResource({ operationId }: { operationId: string }): Promise<SandboxResource> {
  return JSON.parse(await queryLocalD1({ sql: `SELECT json_object('operationId',operationId,'providerObjectId',providerObjectId,
    'requestKey',requestKey,'providerIdempotencyKey',providerIdempotencyKey,'status',status,'desiredState',desiredState,
    'revisionId',revisionId,'accountId',accountId,'mode',mode,'kind',kind,'parentOperationId',couponResourceId,'code',json_extract(specification,'$.terms.code'))
    FROM promotion_discount_resource WHERE operationId=${sqlStringLiteral(operationId)}` }));
}

/** @aiPurpose Query one stored operation and perform only its visible lifecycle action. @aiUsage Prepared creation, sync, recover and disable retain the original operation and provider key. */
export async function sandboxResourceAction({ page, operationId, action }: { page: Page; operationId: string; action?: "createPrepared" | "sync" | "recover" | "disable" }) {
  const before = await readSandboxResource({ operationId });
  await openPromotionPath({ page, pathname: "/admin/promotions" });
  await clickHydratedLocator(page.getByRole("tab", { name: copy.stripe, exact: true }));
  const panel = page.getByRole("tabpanel", { name: copy.stripe, exact: true });
  await fillPromotionField({ scope: panel, label: copy.operationId, value: operationId });
  await clickHydratedLocator(panel.getByRole("button", { name: copy.get, exact: true }));
  const details = page.getByRole("dialog", { name: copy.resourceDetails, exact: true });
  await details.getByText(operationId, { exact: true }).waitFor({ state: "visible", timeout });
  if (action === "disable" && before.status === "disabled") {
    expect(await details.getByRole("button", { name: copy.disable, exact: true }).isEnabled()).toBe(false);
  } else if (action) {
    const completed = page.waitForResponse((response) => response.request().method() === "POST" && new URL(response.url()).pathname === new URL(page.url()).pathname, { timeout });
    await clickHydratedLocator(details.getByRole("button", { name: copy[action], exact: true }));
    if (action === "createPrepared" || action === "disable") {
      await confirmPromotionAction({ page, title: action === "disable" ? copy.disableConfirm
        : formatAdmin("providerWriteConfirm", { account: before.accountId, mode: before.mode }) });
    }
    expect((await completed).status()).toBe(200);
    const expected = action === "disable" || before.desiredState === "disabled" ? "disabled" : "ready";
    const state = details.getByRole("row").filter({ has: page.getByText(copy.state, { exact: true }) });
    await state.getByRole("cell").getByText(copy.resourceStates[expected], { exact: true }).waitFor({ state: "visible", timeout });
  }
  await closePromotionDrawer({ dialog: details, timeoutMs: timeout });
  return readSandboxResource({ operationId });
}

/** @aiPurpose Bind the ready PromotionCode, then publish and activate the original draft. @aiUsage Assertions require the refreshed revision to reach the real activation control. */
export async function activateSandboxCampaign({ page, campaign, resource }: { page: Page; campaign: BrowserPromotionCampaign; resource: SandboxResource }) {
  await openPromotionPath({ page, pathname: "/admin/promotions" });
  const row = page.getByRole("row").filter({ has: page.getByText(campaign.name, { exact: true }) });
  await clickHydratedLocator(row.getByRole("button", { name: copy.edit, exact: true }));
  const editor = page.getByRole("dialog", { name: copy.edit, exact: true });
  await clickHydratedLocator(editor.getByRole("button", { name: copy.loadReadyResources, exact: true }));
  await selectPromotionOption({ page, scope: editor, label: copy.resourceOperationId,
    choice: `${resource.operationId} / ${resource.providerObjectId} / ${resource.accountId} / ${resource.mode}` });
  await clickHydratedLocator(editor.getByRole("button", { name: copy.saveDraft, exact: true }));
  await editor.waitFor({ state: "hidden", timeout });
  const publish = row.getByRole("button", { name: copy.publish, exact: true });
  const savedVersion = await queryLocalD1({ sql: `SELECT draftVersion FROM promotion_campaign WHERE campaignId=${sqlStringLiteral(campaign.campaignId)}` });
  expect(savedVersion).not.toBe("");
  expect(await publish.getAttribute("data-promotion-draft-version")).toBe(savedVersion);
  await clickHydratedLocator(publish);
  await confirmPromotionAction({ page, title: copy.publishConfirm });
  try {
    await expect.poll(() => queryLocalD1({ sql: `SELECT activeRevision FROM promotion_campaign WHERE campaignId=${sqlStringLiteral(campaign.campaignId)}` }), { timeout }).toBe("1");
  } catch (error) {
    const diagnostics = await publish.evaluate((button) => ({
      renderedVersion: button.getAttribute("data-promotion-draft-version"),
      submittedVersion: button.getAttribute("data-promotion-publish-version"),
      status: button.getAttribute("data-promotion-publish-status"),
      outcome: button.getAttribute("data-promotion-publish-outcome"),
    }), undefined, { timeout: PUBLICATION_DIAGNOSTIC_TIMEOUT_MS }).catch(() => ({ unavailable: true }));
    throw new Error(`promotion_sandbox_publication_failed: ${JSON.stringify(diagnostics)}`, { cause: error });
  }
  await clickHydratedLocator(row.getByRole("button", { name: copy.activateSchedule, exact: true }));
  await confirmPromotionAction({ page, title: copy.activateConfirm });
  await expect.poll(() => queryLocalD1({ sql: `SELECT state FROM promotion_campaign WHERE campaignId=${sqlStringLiteral(campaign.campaignId)}` }), { timeout }).toBe("active");
  await clickHydratedLocator(row.getByRole("button", { name: copy.pause, exact: true }));
  await expect.poll(() => queryLocalD1({ sql: `SELECT state FROM promotion_campaign WHERE campaignId=${sqlStringLiteral(campaign.campaignId)}` }), { timeout }).toBe("paused");
  await clickHydratedLocator(row.getByRole("button", { name: copy.activateSchedule, exact: true }));
  await confirmPromotionAction({ page, title: copy.activateConfirm });
  await expect.poll(() => queryLocalD1({ sql: `SELECT state FROM promotion_campaign WHERE campaignId=${sqlStringLiteral(campaign.campaignId)}` }), { timeout }).toBe("active");
}

export interface SandboxResource {
  operationId: string; providerObjectId: string | null; requestKey: string; providerIdempotencyKey: string;
  status: string; desiredState: string; revisionId: string; accountId: string; mode: "test"; code: string | null;
  kind: "coupon" | "promotion_code"; parentOperationId: string | null;
}
