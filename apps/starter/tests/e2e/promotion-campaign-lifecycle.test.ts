/** @aiPurpose Keep one real campaign confirmation and editor alive across delayed native refresh responses. */
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { StandardRPCJsonSerializer, StandardRPCSerializer } from "@orpc/client/standard";
import { chromium, type Browser, type Route } from "playwright";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { browserRpcSerialization } from "@xsaas/saas-server/contracts/browser-rpc-serialization.ts";
import { adminPromotionsBrowserContract } from "@xsaas/saas-server/contracts/browser/admin-promotions.ts";
import { adminPromotionListSchema } from "@xsaas/saas-server/modules/promotion/schemas/promotion-admin.ts";
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { clickHydratedLocator } from "./app-frame";
import { DEFAULT_MESSAGES } from "./auth-helpers";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { confirmPromotionAction, createPromotionBrowserActor, createPromotionViaUi, endPromotionViaUi, fillPromotionField, openPromotionPath, promotionConfirmation, waitForPromotionPreview, type BrowserPromotionCampaign, type PromotionBrowserActor } from "./promotion-workflow-helpers";

const timeout = scaleE2ETimeout(10_000);
const admin = DEFAULT_MESSAGES.Client.Promotion.Admin;
const codec = new StandardRPCSerializer(new StandardRPCJsonSerializer(browserRpcSerialization));
const registry = getCatalogRegistry();
const gift = registry.document.packages.find((entry) => entry.effects.length === 1
  && entry.effects[0]?.kind === "credit_grant" && entry.effects[0].eligibility === "explicit_grant"
  && entry.effects[0].schedule.kind === "payment_once" && entry.effects[0].expiry.kind === "after_days"
  && registry.getWallet(entry.effects[0].wallet).scope.kind === "workspace"
  && registry.getWallet(entry.effects[0].wallet).unit.maximum >= entry.effects[0].amount);
let browser: Browser;
let operator: PromotionBrowserActor | undefined;
let owned: BrowserPromotionCampaign | undefined;
let pageErrors = 0;

beforeAll(async () => {
  browser = await chromium.launch({ headless: true });
});
afterEach(async () => {
  try {
    if (operator && owned) {
      // A save may commit before the browser assertion fails; cleanup follows the persisted name.
      const name = await queryLocalD1({ sql: `SELECT json_extract(draft,'$.name') FROM promotion_campaign WHERE campaignId=${sqlStringLiteral(owned.campaignId)}` });
      await endPromotionViaUi({ page: operator.page, campaign: { ...owned, name } });
    }
    if (pageErrors > 0) {
      throw new Error(`promotion_lifecycle_page_errors: ${pageErrors}`);
    }
  } finally {
    await operator?.context.close();
    operator = undefined;
    owned = undefined;
    pageErrors = 0;
  }
});
afterAll(async () => {
  await browser?.close();
});

test.skipIf(!gift)("PB-CAMPAIGN-LIFECYCLE-01: retains the original Resume confirmation, editor draft and saved row across real refresh commits", async ({ onTestFailed }) => {
  const observations: (() => RefreshObservation)[] = [];
  operator = await createPromotionBrowserActor({ browser, role: "admin" });
  const { page, workspaceId } = operator;
  const observedPage = page;
  onTestFailed(() => {
    console.info(`[E2E campaign refresh] ${JSON.stringify({ pathname: new URL(observedPage.url()).pathname, refreshes: observations.map((observe) => observe()) })}`);
  });
  page.on("pageerror", () => { pageErrors += 1; });
  const campaign = await createPromotionViaUi({ page, packageDefinition: gift!, kind: "redeem_package", quantity: 1,
    onPersisted: (persisted) => { owned = persisted; } });
  await openPromotionPath({ page, pathname: "/admin/promotions" });
  const row = page.getByRole("row").filter({ has: page.getByText(campaign.name, { exact: true }) });
  const stateTag = row.locator("[data-promotion-state]");
  const active = await readCampaign(campaign);
  expect(active.state).toBe("active");
  await expect.poll(() => stateTag.getAttribute("data-promotion-server-version"), { timeout }).toBe(String(active.version));

  const pauseRefresh = await holdNextRefresh({ page, campaign, expected: { state: "paused", version: active.version + 1, revision: 1 } });
  observations.push(pauseRefresh.observe);
  await pauseRefresh.run(async () => {
    await clickHydratedLocator(row.getByRole("button", { name: admin.pause, exact: true }));
    await expect.poll(() => readCampaign(campaign), { timeout }).toMatchObject({ state: "paused", version: active.version + 1 });
    await pauseRefresh.captured();
    expect(await stateTag.getAttribute("data-promotion-server-version")).toBe(String(active.version));
    await clickHydratedLocator(row.getByRole("button", { name: admin.activateSchedule, exact: true }));
    const confirmation = promotionConfirmation({ page, title: admin.activateConfirm });
    await confirmation.waitFor({ state: "visible", timeout });
    const original = await confirmation.elementHandle();
    if (!original) {
      throw new Error("promotion_lifecycle_confirmation_missing");
    }
    pauseRefresh.release();
    // This prop witness requires a React commit, beyond a completed network response.
    await expect.poll(() => stateTag.getAttribute("data-promotion-server-version"), { timeout }).toBe(String(active.version + 1));
    expect(await stateTag.getAttribute("data-promotion-server-state")).toBe("paused");
    expect(await original.evaluate((element) => element.isConnected), "pause refresh retains the original Resume confirmation").toBe(true);
    expect(await original.isVisible(), "original Resume confirmation remains visible after commit").toBe(true);
    await original.dispose();
  });

  const resumeRefresh = await holdNextRefresh({ page, campaign, expected: { state: "active", version: active.version + 2, revision: 1 } });
  observations.push(resumeRefresh.observe);
  await resumeRefresh.run(async () => {
    await confirmPromotionAction({ page, title: admin.activateConfirm });
    await expect.poll(() => readCampaign(campaign), { timeout }).toMatchObject({ state: "active", version: active.version + 2, revision: 1 });
    await resumeRefresh.captured();
    expect(await stateTag.getAttribute("data-promotion-server-version")).toBe(String(active.version + 1));
    await clickHydratedLocator(row.getByRole("button", { name: admin.edit, exact: true }));
    const editor = page.getByRole("dialog", { name: admin.edit, exact: true });
    const editedName = `${campaign.name}-edited`;
    await fillPromotionField({ scope: editor, label: admin.name, value: editedName });
    const nameField = editor.getByLabel(admin.name, { exact: true });
    const original = await nameField.elementHandle();
    if (!original) {
      throw new Error("promotion_lifecycle_editor_missing");
    }
    resumeRefresh.release();
    await expect.poll(() => stateTag.getAttribute("data-promotion-server-version"), { timeout }).toBe(String(active.version + 2));
    expect(await original.evaluate((element) => element.isConnected), "resume refresh retains the original editor input").toBe(true);
    expect(await original.isVisible(), "original editor input remains visible after commit").toBe(true);
    expect(await nameField.inputValue() === editedName, "editor retains the unsaved name after commit").toBe(true);
    await original.dispose();
  });

  const saveRefresh = await holdNextRefresh({ page, campaign, expected: { state: "active", version: active.version + 3, revision: 1 } });
  observations.push(saveRefresh.observe);
  await saveRefresh.run(async () => {
    const editor = page.getByRole("dialog", { name: admin.edit, exact: true });
    await clickHydratedLocator(editor.getByRole("button", { name: admin.preview, exact: true }));
    await waitForPromotionPreview({ scope: editor, timeoutMs: timeout });
    await clickHydratedLocator(editor.getByRole("button", { name: admin.saveDraft, exact: true }));
    await editor.waitFor({ state: "hidden", timeout });
    await expect.poll(() => readCampaign(campaign), { timeout }).toMatchObject({ version: active.version + 3, revision: 1 });
    await saveRefresh.captured();
    const savedRow = page.getByRole("row").filter({ has: page.getByText(`${campaign.name}-edited`, { exact: true }) });
    const publish = savedRow.getByRole("button", { name: admin.publish, exact: true });
    expect(await publish.getAttribute("data-promotion-draft-version")).toBe(String(active.version + 3));
    expect(await savedRow.locator("[data-promotion-state]").getAttribute("data-promotion-server-version")).toBe(String(active.version + 2));
    saveRefresh.release();
    await expect.poll(() => savedRow.locator("[data-promotion-state]").getAttribute("data-promotion-server-version"), { timeout }).toBe(String(active.version + 3));
    expect(await publish.getAttribute("data-promotion-draft-version")).toBe(String(active.version + 3));
    await clickHydratedLocator(publish);
    await confirmPromotionAction({ page, title: admin.publishConfirm });
    await expect.poll(() => readCampaign(campaign), { timeout }).toMatchObject({ state: "active", version: active.version + 4, revision: 2 });
    expect(await queryLocalD1({ sql: `SELECT COUNT(*) FROM promotion_campaign_revision WHERE campaignId=${sqlStringLiteral(campaign.campaignId)}` })).toBe("2");
    expect(await queryLocalD1({ sql: `SELECT COUNT(*) FROM promotion_claim WHERE campaignId=${sqlStringLiteral(campaign.campaignId)}` })).toBe("0");
    expect(await queryLocalD1({ sql: `SELECT COUNT(*) FROM promotion_reward WHERE campaignId=${sqlStringLiteral(campaign.campaignId)}` })).toBe("0");
    expect(await queryLocalD1({ sql: `SELECT COUNT(*) FROM billing_purchase WHERE workspaceId=${sqlStringLiteral(workspaceId)}` })).toBe("0");
  });
}, scaleE2ETimeout(70_000));

async function readCampaign({ campaignId }: BrowserPromotionCampaign): Promise<CampaignObservation> {
  return JSON.parse(await queryLocalD1({ sql: `SELECT json_object('state',state,'version',draftVersion,'revision',activeRevision)
    FROM promotion_campaign WHERE campaignId=${sqlStringLiteral(campaignId)}` }));
}

async function holdNextRefresh({ page, campaign, expected }: {
  page: PromotionBrowserActor["page"]; campaign: BrowserPromotionCampaign; expected: CampaignObservation;
}) {
  let releaseResponse: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => { releaseResponse = resolve; });
  let claimed = false;
  let captured = false;
  let status: number | null = null;
  let serverSnapshot = false;
  let failed = false;
  let stage: RefreshObservation["stage"] = "armed";
  const callbackErrors: unknown[] = [];
  const operationId = adminPromotionsBrowserContract.listPromotionCampaigns["~orpc"].route.operationId;
  if (!operationId) {
    throw new Error("promotion_lifecycle_list_operation_id_missing");
  }
  const url = new URL(`${BROWSER_RPC_BASE_PATH}/${operationId}`, getE2ERuntimeEnv().E2E_BASE_URL).href;
  const handler = async (route: Route) => {
    const request = route.request();
    if (request.method() !== "POST" || request.url() !== url || request.resourceType() !== "fetch" || request.frame() !== page.mainFrame() || claimed) {
      await route.continue();
      return;
    }
    claimed = true;
    stage = "matched";
    try {
      expect(adminPromotionListSchema.parse(codec.deserialize(request.postDataJSON()))).toEqual({ page: { limit: 25 } });
      stage = "input_validated";
      // Hold the actual authorized refresh snapshot; the mutation and its receipt pass through.
      stage = "upstream_pending";
      const response = await route.fetch({ timeout });
      status = response.status();
      stage = "upstream_received";
      expect(response.headers()["content-type"]?.split(";")[0]).toBe("application/json");
      const snapshot: unknown = codec.deserialize(await response.json());
      expect(snapshot).toMatchObject({ items: expect.arrayContaining([expect.objectContaining({
        campaignId: campaign.campaignId, state: expected.state, draftVersion: expected.version, activeRevision: expected.revision,
      })]) });
      stage = "snapshot_validated";
      expect(await readCampaign(campaign)).toEqual(expected);
      stage = "durable_witness_validated";
      serverSnapshot = true;
      captured = true;
      stage = "held";
      await gate;
      stage = "released";
      await route.fulfill({ response });
      stage = "fulfilled";
    } catch (error) {
      failed = true;
      callbackErrors.push(new Error(`promotion_refresh_callback:${stage}`, { cause: error }));
      try {
        await route.abort("failed");
      } catch (abortError) {
        callbackErrors.push(abortError);
      }
    }
  };
  await page.route(url, handler);
  function observe(): RefreshObservation {
    return { stage, captured, status, serverSnapshot, failed, callbackErrors: callbackErrors.length };
  }
  return {
    observe,
    release: () => releaseResponse?.(),
    captured: async () => {
      await expect.poll(() => ({ captured, status, serverSnapshot, failed }), { timeout }).toEqual({ captured: true, status: 200, serverSnapshot: true, failed: false });
    },
    run: async (scenario: () => Promise<void>) => {
      const errors: unknown[] = [];
      try {
        await scenario();
      } catch (error) {
        errors.push(error);
      }
      releaseResponse?.();
      try {
        await page.unrouteAll({ behavior: "wait" });
        expect(failed).toBe(false);
      } catch (error) {
        errors.push(error);
      }
      errors.push(...callbackErrors);
      if (errors.length > 0) {
        throw new AggregateError(errors, `promotion_refresh_failed:${JSON.stringify(observe())}`);
      }
    },
  };
}

interface CampaignObservation { state: string; version: number; revision: number | null }

interface RefreshObservation {
  stage: "armed" | "matched" | "input_validated" | "upstream_pending" | "upstream_received" | "snapshot_validated" | "durable_witness_validated" | "held" | "released" | "fulfilled";
  captured: boolean;
  status: number | null;
  serverSnapshot: boolean;
  failed: boolean;
  callbackErrors: number;
}
