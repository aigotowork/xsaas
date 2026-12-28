/** @aiPurpose Exercise original staff issuance across lost committed replies, refresh, storage failure and live role loss. */
import { afterAll, afterEach, beforeAll, expect, test, type TestContext } from "vitest";
import { StandardRPCJsonSerializer, StandardRPCSerializer } from "@orpc/client/standard";
import { chromium, type Browser, type Page, type Request, type Response, type Route } from "playwright";
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { adminPromotionsBrowserContract } from "@xsaas/saas-server/contracts/browser/admin-promotions.ts";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { browserRpcSerialization } from "@xsaas/saas-server/contracts/browser-rpc-serialization.ts";
import { adminPromotionCodeBatchCreateSchema } from "@xsaas/saas-server/modules/promotion/schemas/promotion-admin.ts";
import { promotionUtcInputValue } from "@xsaas/saas-server/modules/administration/promotion/forms.ts";
import { issuanceDraftStorageKey } from "@xsaas/saas-server/modules/administration/promotion/code-issuance-draft.ts";
import { clickHydratedLocator } from "./app-frame";
import { DEFAULT_MESSAGES } from "./auth-helpers";
import { isPromotionIssuanceRequest, promotionIssuanceArgument, promotionIssuanceRpcUrl } from "./promotion-issuance-request";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { closePromotionDrawer, confirmPromotionAction, createPromotionBrowserActor, createPromotionViaUi, endPromotionViaUi, fillPromotionField, openPromotionPath, type BrowserPromotionCampaign, type PromotionBrowserActor } from "./promotion-workflow-helpers";

const timeout = scaleE2ETimeout(12_000);
const MAX_ISSUANCE_CHECKPOINTS = 64;
const MAX_ISSUANCE_READS = 16;
const origin = new URL(getE2ERuntimeEnv().E2E_BASE_URL).origin;
const issuanceUrl = promotionIssuanceRpcUrl(origin);
const codec = new StandardRPCSerializer(new StandardRPCJsonSerializer(browserRpcSerialization));
const admin = DEFAULT_MESSAGES.Client.Promotion.Admin;
const gift = getCatalogRegistry().document.packages.find((entry) => entry.effects.length > 0 && entry.effects.every((effect) =>
  effect.kind === "credit_grant" && effect.eligibility === "explicit_grant" && effect.schedule.kind === "payment_once"));
let browser: Browser;
let actors: PromotionBrowserActor[] = [];
let campaigns: { page: Page; campaign: BrowserPromotionCampaign }[] = [];
let observations: IssuanceObservation[] = [];
beforeAll(async () => { browser = await chromium.launch({ headless: true }); });
afterEach(async () => {
  const errors: unknown[] = [];
  for (const observation of observations) {
    try {
      await observation.page?.unrouteAll({ behavior: "wait" });
    } catch (error) {
      errors.push(error);
    }
    observation.detachReads?.();
    errors.push(...observation.errors);
  }
  try {
    for (const owned of campaigns) {
      await endPromotionViaUi(owned);
    }
  } catch (error) {
    errors.push(error);
  } finally {
    try {
      await Promise.all(actors.map((actor) => actor.context.close()));
    } catch (error) {
      errors.push(error);
    }
    actors = [];
    campaigns = [];
    observations = [];
  }
  if (errors.length > 0) {
    throw new AggregateError(errors, "promotion_issuance_callback_or_cleanup_failed");
  }
});
afterAll(async () => { await browser?.close(); });

test.skipIf(!gift)("PB-ISSUE-03: committed lost admin reply survives refresh and explicitly recovers the same 100 disabled codes", async (testContext) => {
  const observation = observeIssuance(testContext);
  issuanceCheckpoint({ observation, step: "actor", edge: "start" });
  const operator = await actor();
  issuanceCheckpoint({ observation, step: "actor", edge: "end" });
  observation.page = operator.page;
  observation.detachReads = observeIssuanceReads({ page: operator.page, observation });
  issuanceCheckpoint({ observation, phase: "campaign", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "campaign", edge: "start" });
  const campaign = await campaignFor(operator);
  issuanceCheckpoint({ observation, step: "campaign", edge: "end" });
  const { page } = operator;
  observation.page = page;
  issuanceCheckpoint({ observation, phase: "open_codes", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "codes_tab", edge: "start" });
  await openCodes(page);
  issuanceCheckpoint({ observation, step: "codes_tab", edge: "end" });
  issuanceCheckpoint({ observation, phase: "open_drawer", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "drawer", edge: "start" });
  const form = await openDrawer(page);
  issuanceCheckpoint({ observation, step: "drawer", edge: "end" });
  issuanceCheckpoint({ observation, phase: "fill_command", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "fill_command", edge: "start" });
  await fillCommand({ page, campaign });
  issuanceCheckpoint({ observation, step: "fill_command", edge: "end" });
  let dropped = false;
  let posts = 0;
  await page.route(issuanceUrl, (route) => captureIssuanceRoute({ route, observation, run: async () => {
    if (!issuanceRequest({ request: route.request(), page })) {
      issuanceCheckpoint({ observation, step: "assertion", edge: "start" });
      await route.continue();
      issuanceCheckpoint({ observation, step: "assertion", edge: "end" });
      return;
    }
    posts++;
    observation.submissions++;
    observation.callbackStage = "matched";
    if (posts > 1) {
      issuanceCheckpoint({ observation, step: "assertion", edge: "start" });
      await route.continue();
      issuanceCheckpoint({ observation, step: "assertion", edge: "end" });
      return;
    }
    issuanceCheckpoint({ observation, step: "stored_draft", edge: "start" });
    const originalDraft = await savedCommand(operator);
    issuanceCheckpoint({ observation, step: "stored_draft", edge: "end" });
    const originalCommand = adminPromotionCodeBatchCreateSchema.parse(originalDraft?.command);
    expect(originalCommand).not.toBeNull();
    const submitted = promotionIssuanceArgument(route.request().postDataJSON());
    expect(submitted).toEqual(originalCommand);
    observation.callbackStage = "input_validated";
    observation.callbackStage = "upstream_pending";
    issuanceCheckpoint({ observation, step: "upstream_fetch", edge: "start" });
    const response = await route.fetch();
    issuanceCheckpoint({ observation, step: "upstream_fetch", edge: "end" });
    observation.status = response.status();
    observation.callbackStage = "upstream_received";
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]?.split(";")[0]).toBe("application/json");
    observation.callbackStage = "body_pending";
    issuanceCheckpoint({ observation, step: "upstream_body", edge: "start" });
    const receipt: unknown = codec.deserialize(await response.json());
    issuanceCheckpoint({ observation, step: "upstream_body", edge: "end" });
    observation.callbackStage = "receipt_decoded";
    const identity = `issuanceActorUserId=${sqlStringLiteral(operator.userId)} AND issuanceRequestKey=${sqlStringLiteral(originalCommand.requestKey)}`;
    issuanceCheckpoint({ observation, step: "durable_d1", edge: "start" });
    await expect.poll(() => queryLocalD1({ sql: `SELECT COUNT(*) FROM promotion_code_batch WHERE ${identity}` }), { timeout }).toBe("1");
    issuanceCheckpoint({ observation, step: "durable_d1", edge: "end" });
    issuanceCheckpoint({ observation, step: "durable_d1", edge: "start" });
    const committedBatchId = await queryLocalD1({ sql: `SELECT batchId FROM promotion_code_batch WHERE ${identity}` });
    issuanceCheckpoint({ observation, step: "durable_d1", edge: "end" });
    issuanceCheckpoint({ observation, step: "durable_d1", edge: "start" });
    expect(await queryLocalD1({ sql: `SELECT COUNT(*) FROM promotion_code WHERE batchId=${sqlStringLiteral(committedBatchId)}` })).toBe("100");
    issuanceCheckpoint({ observation, step: "durable_d1", edge: "end" });
    expect(receipt).toMatchObject({ ok: true, value: {
      batch: { batchId: committedBatchId, campaignId: originalCommand.campaignId, ruleKey: originalCommand.ruleKey,
        label: originalCommand.label, count: 100, maximumClaims: originalCommand.batchMaximumClaims, disabledAt: null },
      codes: (await originalCodes(campaign.campaignId)).map((code) => ({ ...code, batchId: committedBatchId,
        campaignId: originalCommand.campaignId, ruleKey: originalCommand.ruleKey, startsAt: originalCommand.startsAt,
        endsAt: originalCommand.endsAt, maximumClaims: originalCommand.maximumClaims, maximumUserClaims: originalCommand.maximumUserClaims })),
    } });
    observation.receiptValidated = true;
    observation.durableWitness = true;
    observation.callbackStage = "durable_witness_validated";
    dropped = true;
    issuanceCheckpoint({ observation, step: "drop_reply", edge: "start" });
    await route.abort("failed");
    issuanceCheckpoint({ observation, step: "drop_reply", edge: "end" });
    observation.dropped = true;
    observation.callbackStage = "reply_dropped";
  } }));
  issuanceCheckpoint({ observation, phase: "dispatch", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "owned_click", edge: "start" });
  await clickHydratedLocator(form.getByRole("button", { name: admin.generateCodes, exact: true }));
  issuanceCheckpoint({ observation, step: "owned_click", edge: "end" });
  issuanceCheckpoint({ observation, phase: "await_lost_reply", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "batch_d1", edge: "start" });
  await expect.poll(async () => ({ batches: await batchCount(campaign.campaignId), dropped }), { timeout }).toEqual({ batches: "1", dropped: true });
  issuanceCheckpoint({ observation, step: "batch_d1", edge: "end" });
  expect(dropped).toBe(true);
  expect(posts).toBe(1);
  issuanceCheckpoint({ observation, step: "stored_draft", edge: "start" });
  const descriptor = await savedCommand(operator);
  issuanceCheckpoint({ observation, step: "stored_draft", edge: "end" });
  expect(descriptor?.command.count).toBe(100);
  expect(descriptor?.command.requestKey).toBeTruthy();
  issuanceCheckpoint({ observation, step: "codes_d1", edge: "start" });
  const original = await originalCodes(campaign.campaignId);
  issuanceCheckpoint({ observation, step: "codes_d1", edge: "end" });
  expect(original).toHaveLength(100);
  issuanceCheckpoint({ observation, step: "durable_d1", edge: "start" });
  const batchId = await queryLocalD1({ sql: `SELECT batchId FROM promotion_code_batch WHERE campaignId=${sqlStringLiteral(campaign.campaignId)}` });
  issuanceCheckpoint({ observation, step: "durable_d1", edge: "end" });
  issuanceCheckpoint({ observation, step: "durable_d1", edge: "start" });
  expect(await queryLocalD1({ sql: `SELECT issuanceRequestKey FROM promotion_code_batch WHERE batchId=${sqlStringLiteral(batchId)} AND issuanceActorUserId=${sqlStringLiteral(operator.userId)}` })).toBe(descriptor!.command.requestKey);
  issuanceCheckpoint({ observation, step: "durable_d1", edge: "end" });
  issuanceCheckpoint({ observation, step: "route_drain", edge: "start" });
  await page.unrouteAll({ behavior: "wait" });
  issuanceCheckpoint({ observation, step: "route_drain", edge: "end" });
  let recoveryPosts = 0;
  const recoveryCommands: unknown[] = [];
  page.on("request", (request) => {
    if (issuanceRequest({ request, page })) {
      recoveryPosts++;
      observation.submissions++;
      try {
        recoveryCommands.push(promotionIssuanceArgument(request.postDataJSON()));
      } catch (error) {
        observation.errors.push(new Error("promotion_issuance_recovery_request_decode", { cause: error }));
      }
    }
  });
  issuanceCheckpoint({ observation, phase: "reload", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "reload", edge: "start" });
  await page.reload();
  issuanceCheckpoint({ observation, step: "reload", edge: "end" });
  issuanceCheckpoint({ observation, phase: "restore_codes", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "codes_tab", edge: "start" });
  await openCodes(page);
  issuanceCheckpoint({ observation, step: "codes_tab", edge: "end" });
  issuanceCheckpoint({ observation, phase: "restore_drawer", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "drawer", edge: "start" });
  const restored = await openDrawer(page);
  issuanceCheckpoint({ observation, step: "drawer", edge: "end" });
  issuanceCheckpoint({ observation, step: "visible_wait", edge: "start" });
  await restored.locator('[data-promotion-issuance-state="saved"]').waitFor({ state: "visible", timeout });
  issuanceCheckpoint({ observation, step: "visible_wait", edge: "end" });
  expect(recoveryPosts).toBe(0);
  issuanceCheckpoint({ observation, step: "stored_draft", edge: "start" });
  expect((await savedCommand(operator))?.command).toEqual(descriptor?.command);
  issuanceCheckpoint({ observation, step: "stored_draft", edge: "end" });
  issuanceCheckpoint({ observation, step: "assertion", edge: "start" });
  expect(await restored.getByLabel(admin.startsUtc, { exact: true }).inputValue()).toBe(promotionUtcInputValue(descriptor!.command.startsAt));
  issuanceCheckpoint({ observation, step: "assertion", edge: "end" });
  issuanceCheckpoint({ observation, step: "assertion", edge: "start" });
  expect(await restored.getByLabel(admin.endsUtc, { exact: true }).inputValue()).toBe(promotionUtcInputValue(descriptor!.command.endsAt));
  issuanceCheckpoint({ observation, step: "assertion", edge: "end" });
  issuanceCheckpoint({ observation, step: "assertion", edge: "start" });
  expect(await restored.getByRole("button", { name: admin.generateCodes, exact: true }).isEnabled()).toBe(false);
  issuanceCheckpoint({ observation, step: "assertion", edge: "end" });
  issuanceCheckpoint({ observation, phase: "read_receipt", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "read_owned_click", edge: "start" });
  await restored.getByRole("button", { name: admin.issuanceRead, exact: true }).click();
  issuanceCheckpoint({ observation, step: "read_owned_click", edge: "end" });
  issuanceCheckpoint({ observation, step: "receipt_visible", edge: "start" });
  await restored.locator(`[data-promotion-issuance-receipt="${batchId}"]`).waitFor({ state: "visible", timeout });
  issuanceCheckpoint({ observation, step: "receipt_visible", edge: "end" });
  issuanceCheckpoint({ observation, step: "receipt_rows", edge: "start" });
  expect(await restored.locator("[data-promotion-issuance-receipt]").getByRole("row").count()).toBe(101);
  issuanceCheckpoint({ observation, step: "receipt_rows", edge: "end" });
  issuanceCheckpoint({ observation, step: "batch_d1", edge: "start" });
  expect(await batchCount(campaign.campaignId)).toBe("1");
  issuanceCheckpoint({ observation, step: "batch_d1", edge: "end" });
  issuanceCheckpoint({ observation, step: "drawer_close", edge: "start" });
  await closePromotionDrawer({ dialog: restored, timeoutMs: timeout });
  issuanceCheckpoint({ observation, step: "drawer_close", edge: "end" });
  const panel = page.getByRole("tabpanel", { name: admin.codes, exact: true });
  const batchRow = panel.getByRole("row").filter({ has: page.getByText(`PB-ISSUE-${campaign.campaignId}`, { exact: true }) });
  issuanceCheckpoint({ observation, phase: "disable_batch", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "owned_click", edge: "start" });
  await clickHydratedLocator(batchRow.getByRole("button", { name: admin.disable, exact: true }));
  issuanceCheckpoint({ observation, step: "owned_click", edge: "end" });
  issuanceCheckpoint({ observation, step: "confirmation", edge: "start" });
  await confirmPromotionAction({ page, title: admin.disableBatchConfirm });
  issuanceCheckpoint({ observation, step: "confirmation", edge: "end" });
  const codeRow = panel.getByRole("row").filter({ has: page.getByText(original[0].codeId, { exact: true }) });
  issuanceCheckpoint({ observation, phase: "disable_code", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "owned_click", edge: "start" });
  await clickHydratedLocator(codeRow.getByRole("button", { name: admin.disable, exact: true }));
  issuanceCheckpoint({ observation, step: "owned_click", edge: "end" });
  issuanceCheckpoint({ observation, step: "confirmation", edge: "start" });
  await confirmPromotionAction({ page, title: admin.disableCodeConfirm });
  issuanceCheckpoint({ observation, step: "confirmation", edge: "end" });
  issuanceCheckpoint({ observation, step: "durable_d1", edge: "start" });
  await expect.poll(() => queryLocalD1({ sql: `SELECT COUNT(*) FROM promotion_code WHERE batchId=${sqlStringLiteral(batchId)} AND disabledAt IS NOT NULL` }), { timeout }).toBe("1");
  issuanceCheckpoint({ observation, step: "durable_d1", edge: "end" });
  issuanceCheckpoint({ observation, phase: "read_disabled_receipt", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "codes_d1", edge: "start" });
  const disabled = await originalCodes(campaign.campaignId);
  issuanceCheckpoint({ observation, step: "codes_d1", edge: "end" });
  issuanceCheckpoint({ observation, step: "drawer", edge: "start" });
  const recovery = await openDrawer(page);
  issuanceCheckpoint({ observation, step: "drawer", edge: "end" });
  issuanceCheckpoint({ observation, step: "read_owned_click", edge: "start" });
  await recovery.getByRole("button", { name: admin.issuanceRead, exact: true }).click();
  issuanceCheckpoint({ observation, step: "read_owned_click", edge: "end" });
  issuanceCheckpoint({ observation, step: "receipt_visible", edge: "start" });
  await recovery.locator(`[data-promotion-issuance-receipt="${batchId}"]`).waitFor({ state: "visible", timeout });
  issuanceCheckpoint({ observation, step: "receipt_visible", edge: "end" });
  const receipt = recovery.locator("[data-promotion-issuance-receipt]");
  issuanceCheckpoint({ observation, step: "receipt_rows", edge: "start" });
  expect(await receipt.getByRole("row").count()).toBe(101);
  issuanceCheckpoint({ observation, step: "receipt_rows", edge: "end" });
  issuanceCheckpoint({ observation, step: "disabled_labels", edge: "start" });
  expect(await receipt.getByText(admin.disabled, { exact: true }).count()).toBe(2);
  issuanceCheckpoint({ observation, step: "disabled_labels", edge: "end" });
  issuanceCheckpoint({ observation, phase: "explicit_replay", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "replay_owned_click", edge: "start" });
  await recovery.getByRole("button", { name: admin.issuanceReplay, exact: true }).click();
  issuanceCheckpoint({ observation, step: "replay_owned_click", edge: "end" });
  issuanceCheckpoint({ observation, step: "assertion", edge: "start" });
  await expect.poll(() => recovery.locator("form").getAttribute("data-promotion-batch-outcome"), { timeout }).toBe("reconciled");
  issuanceCheckpoint({ observation, step: "assertion", edge: "end" });
  issuanceCheckpoint({ observation, step: "codes_d1", edge: "start" });
  expect(await originalCodes(campaign.campaignId)).toEqual(disabled);
  issuanceCheckpoint({ observation, step: "codes_d1", edge: "end" });
  issuanceCheckpoint({ observation, step: "batch_d1", edge: "start" });
  expect(await batchCount(campaign.campaignId)).toBe("1");
  issuanceCheckpoint({ observation, step: "batch_d1", edge: "end" });
  issuanceCheckpoint({ observation, step: "stored_draft", edge: "start" });
  expect((await savedCommand(operator))?.command).toEqual(descriptor?.command);
  issuanceCheckpoint({ observation, step: "stored_draft", edge: "end" });
  expect(recoveryPosts).toBe(1);
  expect(recoveryCommands).toEqual([descriptor?.command]);
  issuanceCheckpoint({ observation, step: "durable_d1", edge: "start" });
  expect(await queryLocalD1({ sql: `SELECT COUNT(*) FROM promotion_claim WHERE campaignId=${sqlStringLiteral(campaign.campaignId)}` })).toBe("0");
  issuanceCheckpoint({ observation, step: "durable_d1", edge: "end" });
  issuanceCheckpoint({ observation, step: "durable_d1", edge: "start" });
  expect(await queryLocalD1({ sql: `SELECT COUNT(*) FROM promotion_reward WHERE campaignId=${sqlStringLiteral(campaign.campaignId)}` })).toBe("0");
  issuanceCheckpoint({ observation, step: "durable_d1", edge: "end" });
  issuanceCheckpoint({ observation, step: "drawer_close", edge: "start" });
  await closePromotionDrawer({ dialog: recovery, timeoutMs: timeout });
  issuanceCheckpoint({ observation, step: "drawer_close", edge: "end" });
  issuanceCheckpoint({ observation, phase: "completed", step: "phase", edge: "start" });
}, scaleE2ETimeout(60_000));


test.each(["corrupt", "unavailable"] as const)("PB-ISSUE-04: %s storage blocks new issuance and mount/reopen performs no POST", async (kind) => {
  const operator = await actor();
  const { page } = operator;
  await openPromotionPath({ page, pathname: "/admin/promotions" });
  const key = storageKey(operator);
  if (kind === "corrupt") {
    await page.evaluate((value) => sessionStorage.setItem(value, "{broken"), key);
  } else {
    await page.addInitScript(() => { Object.defineProperty(window, "sessionStorage", { get() { throw new Error("fixture_storage_unavailable"); } }); });
  }
  let posts = 0;
  page.on("request", (request) => {
    if (issuanceRequest({ request, page })) {
      posts++;
    }
  });
  await openPromotionPath({ page, pathname: "/admin/promotions" });
  await openCodes(page);
  const form = await openDrawer(page);
  await form.getByText(admin.issuanceStorageBlocked, { exact: true }).waitFor({ state: "visible", timeout });
  expect(await form.getByRole("button", { name: admin.generateCodes, exact: true }).isEnabled()).toBe(false);
  expect(await form.getByRole("button", { name: admin.issuanceReplay, exact: true }).isEnabled()).toBe(false);
  await closePromotionDrawer({ dialog: form, timeoutMs: timeout });
  await page.reload();
  await openCodes(page);
  const reopened = await openDrawer(page);
  await reopened.getByText(admin.issuanceStorageBlocked, { exact: true }).waitFor({ state: "visible", timeout });
  expect(posts).toBe(0);
  await closePromotionDrawer({ dialog: reopened, timeoutMs: timeout });
});

test.skipIf(!gift)("PB-ISSUE-05: live role loss refuses an already-mounted original replay without rotating key", async () => {
  const operator = await actor();
  const campaign = await campaignFor(operator);
  const { page } = operator;
  await openCodes(page);
  const form = await openDrawer(page);
  await fillCommand({ page, campaign });
  await clickHydratedLocator(form.getByRole("button", { name: admin.generateCodes, exact: true }));
  await form.locator("[data-promotion-issuance-receipt]").waitFor({ state: "visible", timeout });
  const before = await savedCommand(operator);
  const codes = await originalCodes(campaign.campaignId);
  await queryLocalD1({ sql: `UPDATE user SET role='user' WHERE id=${sqlStringLiteral(operator.userId)}` });
  try {
    await clickHydratedLocator(form.getByRole("button", { name: admin.issuanceReplay, exact: true }));
    await expect.poll(() => form.locator("form").getAttribute("data-promotion-batch-outcome"), { timeout }).toBe("unknown");
    expect((await savedCommand(operator))?.command).toEqual(before?.command);
    expect(await originalCodes(campaign.campaignId)).toEqual(codes);
    expect(await batchCount(campaign.campaignId)).toBe("1");
    expect(await form.getByRole("button", { name: admin.generateCodes, exact: true }).isEnabled()).toBe(false);
  } finally {
    await queryLocalD1({ sql: `UPDATE user SET role='admin' WHERE id=${sqlStringLiteral(operator.userId)}` });
  }
  await closePromotionDrawer({ dialog: form, timeoutMs: timeout });
});


test.skipIf(!gift)("PB-ISSUE-06: unknown refusal then explicit same-key correction survives refresh and issues one actual batch", async (testContext) => {
  const observation = observeIssuance(testContext);
  issuanceCheckpoint({ observation, step: "actor", edge: "start" });
  const operator = await actor();
  issuanceCheckpoint({ observation, step: "actor", edge: "end" });
  observation.page = operator.page;
  observation.detachReads = observeIssuanceReads({ page: operator.page, observation });
  issuanceCheckpoint({ observation, phase: "campaign", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "campaign", edge: "start" });
  const campaign = await campaignFor(operator);
  issuanceCheckpoint({ observation, step: "campaign", edge: "end" });
  const { page } = operator;
  observation.page = page;
  issuanceCheckpoint({ observation, phase: "open_codes", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "codes_tab", edge: "start" });
  await openCodes(page);
  issuanceCheckpoint({ observation, step: "codes_tab", edge: "end" });
  issuanceCheckpoint({ observation, phase: "open_drawer", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "drawer", edge: "start" });
  const form = await openDrawer(page);
  issuanceCheckpoint({ observation, step: "drawer", edge: "end" });
  issuanceCheckpoint({ observation, phase: "fill_command", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "fill_command", edge: "start" });
  await fillCommand({ page, campaign });
  issuanceCheckpoint({ observation, step: "fill_command", edge: "end" });
  issuanceCheckpoint({ observation, step: "fill_field", edge: "start" });
  await fillPromotionField({ scope: form, label: admin.ruleKey, value: "missing-rule" });
  issuanceCheckpoint({ observation, step: "fill_field", edge: "end" });
  let dropped = false;
  let posts = 0;
  const submittedCommands: unknown[] = [];
  page.on("request", (request) => {
    if (issuanceRequest({ request, page })) {
      posts++;
      observation.submissions++;
      try {
        submittedCommands.push(promotionIssuanceArgument(request.postDataJSON()));
      } catch (error) {
        observation.errors.push(new Error("promotion_issuance_request_decode", { cause: error }));
      }
    }
  });
  await page.route(issuanceUrl, (route) => captureIssuanceRoute({ route, observation, run: async () => {
    if (!issuanceRequest({ request: route.request(), page }) || dropped) {
      issuanceCheckpoint({ observation, step: "assertion", edge: "start" });
      await route.continue();
      issuanceCheckpoint({ observation, step: "assertion", edge: "end" });
      return;
    }
    observation.callbackStage = "matched";
    issuanceCheckpoint({ observation, step: "stored_draft", edge: "start" });
    const stored = await savedCommand(operator);
    issuanceCheckpoint({ observation, step: "stored_draft", edge: "end" });
    expect(promotionIssuanceArgument(route.request().postDataJSON())).toEqual(stored?.command);
    observation.callbackStage = "input_validated";
    observation.callbackStage = "upstream_pending";
    issuanceCheckpoint({ observation, step: "upstream_fetch", edge: "start" });
    const response = await route.fetch();
    issuanceCheckpoint({ observation, step: "upstream_fetch", edge: "end" });
    observation.status = response.status();
    observation.callbackStage = "upstream_received";
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]?.split(";")[0]).toBe("application/json");
    observation.callbackStage = "body_pending";
    issuanceCheckpoint({ observation, step: "upstream_body", edge: "start" });
    expect(codec.deserialize(await response.json())).toEqual({ ok: false, error: { code: "not_eligible" } });
    issuanceCheckpoint({ observation, step: "upstream_body", edge: "end" });
    observation.receiptValidated = true;
    observation.callbackStage = "receipt_validated";
    issuanceCheckpoint({ observation, step: "batch_d1", edge: "start" });
    expect(await batchCount(campaign.campaignId)).toBe("0");
    issuanceCheckpoint({ observation, step: "batch_d1", edge: "end" });
    observation.durableWitness = true;
    observation.callbackStage = "durable_witness_validated";
    dropped = true;
    issuanceCheckpoint({ observation, step: "drop_reply", edge: "start" });
    await route.abort("failed");
    issuanceCheckpoint({ observation, step: "drop_reply", edge: "end" });
    observation.dropped = true;
    observation.callbackStage = "reply_dropped";
  } }));
  issuanceCheckpoint({ observation, phase: "dispatch", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "owned_click", edge: "start" });
  await clickHydratedLocator(form.getByRole("button", { name: admin.generateCodes, exact: true }));
  issuanceCheckpoint({ observation, step: "owned_click", edge: "end" });
  issuanceCheckpoint({ observation, phase: "await_lost_reply", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "assertion", edge: "start" });
  await expect.poll(() => form.locator("form").getAttribute("data-promotion-batch-outcome"), { timeout }).toBe("unknown");
  issuanceCheckpoint({ observation, step: "assertion", edge: "end" });
  expect(dropped).toBe(true);
  expect(posts).toBe(1);
  issuanceCheckpoint({ observation, step: "assertion", edge: "start" });
  expect(await form.getByRole("button", { name: admin.issuanceCorrect, exact: true }).isEnabled()).toBe(false);
  issuanceCheckpoint({ observation, step: "assertion", edge: "end" });
  issuanceCheckpoint({ observation, step: "assertion", edge: "start" });
  expect(await form.getByRole("button", { name: admin.issuanceNew, exact: true }).isEnabled()).toBe(false);
  issuanceCheckpoint({ observation, step: "assertion", edge: "end" });
  issuanceCheckpoint({ observation, step: "stored_draft", edge: "start" });
  const original = await savedCommand(operator);
  issuanceCheckpoint({ observation, step: "stored_draft", edge: "end" });
  const originalCommand = adminPromotionCodeBatchCreateSchema.parse(original?.command);
  expect(submittedCommands).toEqual([originalCommand]);
  issuanceCheckpoint({ observation, step: "route_drain", edge: "start" });
  await page.unrouteAll({ behavior: "wait" });
  issuanceCheckpoint({ observation, step: "route_drain", edge: "end" });
  issuanceCheckpoint({ observation, phase: "reload", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "reload", edge: "start" });
  await page.reload();
  issuanceCheckpoint({ observation, step: "reload", edge: "end" });
  issuanceCheckpoint({ observation, phase: "restore_codes", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "codes_tab", edge: "start" });
  await openCodes(page);
  issuanceCheckpoint({ observation, step: "codes_tab", edge: "end" });
  issuanceCheckpoint({ observation, phase: "restore_drawer", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "drawer", edge: "start" });
  const recovered = await openDrawer(page);
  issuanceCheckpoint({ observation, step: "drawer", edge: "end" });
  expect(posts).toBe(1);
  issuanceCheckpoint({ observation, phase: "explicit_replay", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "replay_owned_click", edge: "start" });
  await recovered.getByRole("button", { name: admin.issuanceReplay, exact: true }).click();
  issuanceCheckpoint({ observation, step: "replay_owned_click", edge: "end" });
  issuanceCheckpoint({ observation, step: "visible_wait", edge: "start" });
  await recovered.locator('[data-promotion-issuance-phase="refused"]').waitFor({ state: "visible", timeout });
  issuanceCheckpoint({ observation, step: "visible_wait", edge: "end" });
  issuanceCheckpoint({ observation, step: "assertion", edge: "start" });
  await expect.poll(() => recovered.locator("form").getAttribute("data-promotion-batch-outcome"), { timeout }).toBe("not_eligible");
  issuanceCheckpoint({ observation, step: "assertion", edge: "end" });
  expect(posts).toBe(2);
  expect(submittedCommands).toEqual([originalCommand, originalCommand]);
  issuanceCheckpoint({ observation, step: "assertion", edge: "start" });
  expect(await recovered.getByRole("button", { name: admin.issuanceNew, exact: true }).isEnabled()).toBe(false);
  issuanceCheckpoint({ observation, step: "assertion", edge: "end" });
  issuanceCheckpoint({ observation, phase: "explicit_correction", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "owned_click", edge: "start" });
  await recovered.getByRole("button", { name: admin.issuanceCorrect, exact: true }).click();
  issuanceCheckpoint({ observation, step: "owned_click", edge: "end" });
  issuanceCheckpoint({ observation, step: "fill_field", edge: "start" });
  await fillPromotionField({ scope: recovered, label: admin.ruleKey, value: campaign.ruleKey });
  issuanceCheckpoint({ observation, step: "fill_field", edge: "end" });
  issuanceCheckpoint({ observation, step: "correction_owned_click", edge: "start" });
  await recovered.getByRole("button", { name: admin.issuanceCorrectSubmit, exact: true }).click();
  issuanceCheckpoint({ observation, step: "correction_owned_click", edge: "end" });
  issuanceCheckpoint({ observation, step: "receipt_visible", edge: "start" });
  await recovered.locator("[data-promotion-issuance-receipt]").waitFor({ state: "visible", timeout });
  issuanceCheckpoint({ observation, step: "receipt_visible", edge: "end" });
  expect(posts).toBe(3);
  issuanceCheckpoint({ observation, step: "stored_draft", edge: "start" });
  const corrected = await savedCommand(operator);
  issuanceCheckpoint({ observation, step: "stored_draft", edge: "end" });
  expect(corrected?.command).toEqual(original?.command);
  expect(corrected?.correction?.requestKey).toBe(original?.command.requestKey);
  expect(corrected?.correction?.ruleKey).toBe(campaign.ruleKey);
  const correctedCommand = { ...originalCommand, ruleKey: campaign.ruleKey };
  expect(corrected?.correction).toEqual(correctedCommand);
  expect(submittedCommands).toEqual([originalCommand, originalCommand, correctedCommand]);
  issuanceCheckpoint({ observation, step: "batch_d1", edge: "start" });
  expect(await batchCount(campaign.campaignId)).toBe("1");
  issuanceCheckpoint({ observation, step: "batch_d1", edge: "end" });
  issuanceCheckpoint({ observation, step: "drawer_close", edge: "start" });
  await closePromotionDrawer({ dialog: recovered, timeoutMs: timeout });
  issuanceCheckpoint({ observation, step: "drawer_close", edge: "end" });
  issuanceCheckpoint({ observation, phase: "reload", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "reload", edge: "start" });
  await page.reload();
  issuanceCheckpoint({ observation, step: "reload", edge: "end" });
  issuanceCheckpoint({ observation, phase: "restore_codes", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "codes_tab", edge: "start" });
  await openCodes(page);
  issuanceCheckpoint({ observation, step: "codes_tab", edge: "end" });
  issuanceCheckpoint({ observation, phase: "restore_drawer", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "drawer", edge: "start" });
  const reopened = await openDrawer(page);
  issuanceCheckpoint({ observation, step: "drawer", edge: "end" });
  issuanceCheckpoint({ observation, phase: "read_receipt", step: "phase", edge: "start" });
  issuanceCheckpoint({ observation, step: "read_owned_click", edge: "start" });
  await reopened.getByRole("button", { name: admin.issuanceRead, exact: true }).click();
  issuanceCheckpoint({ observation, step: "read_owned_click", edge: "end" });
  issuanceCheckpoint({ observation, step: "receipt_visible", edge: "start" });
  await reopened.locator("[data-promotion-issuance-receipt]").waitFor({ state: "visible", timeout });
  issuanceCheckpoint({ observation, step: "receipt_visible", edge: "end" });
  expect(posts).toBe(3);
  issuanceCheckpoint({ observation, step: "stored_draft", edge: "start" });
  expect((await savedCommand(operator))?.command).toEqual(original?.command);
  issuanceCheckpoint({ observation, step: "stored_draft", edge: "end" });
  issuanceCheckpoint({ observation, step: "assertion", edge: "start" });
  expect(await reopened.getByText(admin.issuanceCorrectionLost, { exact: true }).count()).toBe(0);
  issuanceCheckpoint({ observation, step: "assertion", edge: "end" });
  issuanceCheckpoint({ observation, step: "batch_d1", edge: "start" });
  expect(await batchCount(campaign.campaignId)).toBe("1");
  issuanceCheckpoint({ observation, step: "batch_d1", edge: "end" });
  issuanceCheckpoint({ observation, step: "drawer_close", edge: "start" });
  await closePromotionDrawer({ dialog: reopened, timeoutMs: timeout });
  issuanceCheckpoint({ observation, step: "drawer_close", edge: "end" });
  issuanceCheckpoint({ observation, phase: "completed", step: "phase", edge: "start" });
}, scaleE2ETimeout(60_000));


async function actor() {
  const result = await createPromotionBrowserActor({ browser, role: "admin" });
  actors.push(result);
  return result;
}

async function campaignFor(operator: PromotionBrowserActor) {
  if (!gift) {
    throw new Error("issuance_browser_package_missing");
  }
  return createPromotionViaUi({ page: operator.page, packageDefinition: gift, kind: "redeem_package", quantity: 1,
    onPersisted: (campaign) => { campaigns.push({ page: operator.page, campaign }); } });
}

async function openCodes(page: Page) {
  await clickHydratedLocator(page.getByRole("tab", { name: admin.codes, exact: true }));
}

async function openDrawer(page: Page) {
  const observation = observations.find((entry) => entry.page === page);
  issuanceCheckpoint({ observation, step: "drawer_open_click", edge: "start" });
  await clickHydratedLocator(page.getByRole("button", { name: admin.newBatch, exact: true }));
  issuanceCheckpoint({ observation, step: "drawer_open_click", edge: "end" });
  const form = page.getByRole("dialog", { name: admin.newBatch, exact: true });
  issuanceCheckpoint({ observation, step: "drawer_state_visible", edge: "start" });
  await form.locator("[data-promotion-issuance-state]").waitFor({ state: "visible", timeout });
  issuanceCheckpoint({ observation, step: "drawer_state_visible", edge: "end" });
  return form;
}

async function fillCommand({ page, campaign }: { page: Page; campaign: BrowserPromotionCampaign }) {
  const window: { startsAt: number; endsAt: number } = JSON.parse(await queryLocalD1({ sql: `SELECT json_object('startsAt',json_extract(terms,'$.startsAt'),'endsAt',json_extract(terms,'$.endsAt')) FROM promotion_campaign_revision WHERE campaignId=${sqlStringLiteral(campaign.campaignId)} AND revision=1` }));
  const form = page.getByRole("dialog", { name: admin.newBatch, exact: true });
  for (const [label, value] of [[admin.campaignId, campaign.campaignId], [admin.ruleKey, campaign.ruleKey], [admin.label, `PB-ISSUE-${campaign.campaignId}`],
    [admin.count, "100"], [admin.batchMaximumClaims, "100"], [admin.startsUtc, promotionUtcInputValue(window.startsAt)], [admin.endsUtc, promotionUtcInputValue(window.endsAt)]]) {
    await fillPromotionField({ scope: form, label, value });
  }
}

function storageKey(operator: PromotionBrowserActor) {
  return issuanceDraftStorageKey({ installation: new URL(getE2ERuntimeEnv().E2E_BASE_URL).origin, staffUserId: operator.userId });
}

async function savedCommand(operator: PromotionBrowserActor) {
  return operator.page.evaluate((key) => JSON.parse(sessionStorage.getItem(key) ?? "null") as { command: { requestKey: string; count: number; startsAt: number; endsAt: number }; correction: { requestKey: string; ruleKey: string } | null; phase: string } | null, storageKey(operator));
}

function batchCount(campaignId: string) {
  return queryLocalD1({ sql: `SELECT COUNT(*) FROM promotion_code_batch WHERE campaignId=${sqlStringLiteral(campaignId)}` });
}

async function originalCodes(campaignId: string): Promise<{ codeId: string; code: string; disabledAt: number | null }[]> {
  return JSON.parse(await queryLocalD1({ sql: `SELECT json_group_array(json_object('codeId',codeId,'code',code,'disabledAt',disabledAt)) FROM (SELECT codeId,code,disabledAt FROM promotion_code WHERE campaignId=${sqlStringLiteral(campaignId)} ORDER BY codeId DESC)` }));
}

function issuanceRequest({ request, page }: { request: Request; page: Page }) {
  return isPromotionIssuanceRequest({ method: request.method(), url: request.url(), origin,
    resourceType: request.resourceType(), isMainFrame: request.frame() === page.mainFrame() });
}

function observeIssuance({ onTestFailed, onTestFinished, signal }: Pick<TestContext, "onTestFailed" | "onTestFinished" | "signal">): IssuanceObservation {
  const observation: IssuanceObservation = {
    phase: "actor", callbackStage: "armed", submissions: 0, status: null,
    receiptValidated: false, durableWitness: false, dropped: false, errors: [],
    startedAt: performance.now(), checkpoints: [], checkpointsOmitted: 0, reads: [], readsOmitted: 0, readCount: 0,
  };
  observations.push(observation);
  issuanceCheckpoint({ observation, step: "phase", edge: "start" });
  let abortedSnapshot: ReturnType<typeof issuanceSnapshot> | undefined;
  function captureAbort() {
    abortedSnapshot = issuanceSnapshot(observation);
  }
  signal.addEventListener("abort", captureAbort, { once: true });
  onTestFinished(() => {
    signal.removeEventListener("abort", captureAbort);
    observation.detachReads?.();
  });
  onTestFailed(() => {
    console.info(`[E2E issuance phases] ${JSON.stringify(abortedSnapshot ?? issuanceSnapshot(observation))}`);
  });
  return observation;
}

function issuanceSnapshot(observation: IssuanceObservation) {
  return {
    phase: observation.phase, callbackStage: observation.callbackStage,
    elapsedMs: performance.now() - observation.startedAt,
    checkpoints: observation.checkpoints.map((entry) => ({ ...entry })), checkpointsOmitted: observation.checkpointsOmitted,
    reads: observation.reads.map((entry) => ({ ...entry })), readsOmitted: observation.readsOmitted, readCount: observation.readCount,
    pathname: observation.page ? new URL(observation.page.url()).pathname : null,
    submissions: observation.submissions, status: observation.status,
    receiptValidated: observation.receiptValidated, durableWitness: observation.durableWitness,
    dropped: observation.dropped, callbackErrors: observation.errors.length,
  };
}

async function captureIssuanceRoute({ route, observation, run }: {
  route: Route; observation: IssuanceObservation; run: () => Promise<void>;
}): Promise<void> {
  try {
    await run();
  } catch (error) {
    observation.errors.push(new Error(`promotion_issuance_callback:${observation.callbackStage}`, { cause: error }));
    try {
      await route.abort("failed");
    } catch (abortError) {
      observation.errors.push(abortError);
    }
  }
}

interface IssuanceObservation {
  phase: "actor" | "campaign" | "open_codes" | "open_drawer" | "fill_command" | "dispatch" | "await_lost_reply" | "reload" | "restore_codes" | "restore_drawer" | "read_receipt" | "disable_batch" | "disable_code" | "read_disabled_receipt" | "explicit_replay" | "explicit_correction" | "completed";
  callbackStage: "armed" | "matched" | "input_validated" | "upstream_pending" | "upstream_received" | "body_pending" | "receipt_decoded" | "receipt_validated" | "durable_witness_validated" | "reply_dropped";
  page?: Page;
  submissions: number;
  status: number | null;
  receiptValidated: boolean;
  durableWitness: boolean;
  dropped: boolean;
  errors: unknown[];
  startedAt: number;
  checkpoints: IssuanceCheckpoint[];
  checkpointsOmitted: number;
  reads: IssuanceReadObservation[];
  readsOmitted: number;
  readCount: number;
  detachReads?: () => void;
}

function issuanceCheckpoint({ observation, phase, step, edge }: {
  observation: IssuanceObservation | undefined; phase?: IssuanceObservation["phase"];
  step: IssuanceCheckpoint["step"]; edge: IssuanceCheckpoint["edge"];
}): void {
  if (!observation) {
    return;
  }
  if (phase) {
    observation.phase = phase;
  }
  if (observation.checkpoints.length === MAX_ISSUANCE_CHECKPOINTS) {
    observation.checkpoints.shift();
    observation.checkpointsOmitted++;
  }
  observation.checkpoints.push({ phase: observation.phase, step, edge, elapsedMs: performance.now() - observation.startedAt });
}

function observeIssuanceReads({ page, observation }: { page: Page; observation: IssuanceObservation }): () => void {
  const operations = [adminPromotionsBrowserContract.listPromotionCodeBatches, adminPromotionsBrowserContract.listPromotionCodes].map((operation) => {
    const operationId = operation["~orpc"].route.operationId;
    if (!operationId) {
      throw new Error("issuance_read_operation_id_missing");
    }
    return { operationId, url: new URL(`${BROWSER_RPC_BASE_PATH}/${operationId}`, origin).href };
  });
  const requests = new WeakMap<Request, IssuanceReadObservation>();
  function onRequest(request: Request) {
    const operation = operations.find((entry) => entry.url === request.url());
    if (!operation || request.method() !== "POST" || request.resourceType() !== "fetch" || request.frame() !== page.mainFrame()) {
      return;
    }
    const read: IssuanceReadObservation = {
      ordinal: ++observation.readCount, operationId: operation.operationId,
      startedMs: performance.now() - observation.startedAt, status: null, finished: false, failed: false,
    };
    requests.set(request, read);
    if (observation.reads.length === MAX_ISSUANCE_READS) {
      observation.reads.shift();
      observation.readsOmitted++;
    }
    observation.reads.push(read);
  }
  function onResponse(response: Response) {
    const read = requests.get(response.request());
    if (read) {
      read.status = response.status();
      read.responseMs = performance.now() - observation.startedAt;
    }
  }
  function onFinished(request: Request) {
    const read = requests.get(request);
    if (read) {
      read.finished = true;
      read.terminalMs = performance.now() - observation.startedAt;
    }
  }
  function onFailed(request: Request) {
    const read = requests.get(request);
    if (read) {
      read.failed = true;
      read.terminalMs = performance.now() - observation.startedAt;
    }
  }
  page.on("request", onRequest);
  page.on("response", onResponse);
  page.on("requestfinished", onFinished);
  page.on("requestfailed", onFailed);
  return () => {
    page.off("request", onRequest);
    page.off("response", onResponse);
    page.off("requestfinished", onFinished);
    page.off("requestfailed", onFailed);
  };
}

interface IssuanceCheckpoint {
  phase: IssuanceObservation["phase"];
  step: "phase" | "actor" | "campaign" | "codes_tab" | "drawer" | "drawer_open_click" | "drawer_state_visible" | "fill_command" | "upstream_fetch" | "upstream_body" | "drop_reply" | "stored_draft" | "codes_d1" | "batch_d1" | "durable_d1" | "reload" | "route_drain" | "drawer_close" | "confirmation" | "read_owned_click" | "replay_owned_click" | "correction_owned_click" | "owned_click" | "fill_field" | "visible_wait" | "receipt_visible" | "receipt_rows" | "disabled_labels" | "assertion";
  edge: "start" | "end";
  elapsedMs: number;
}

interface IssuanceReadObservation {
  ordinal: number;
  operationId: string;
  startedMs: number;
  status: number | null;
  responseMs?: number;
  terminalMs?: number;
  finished: boolean;
  failed: boolean;
}
