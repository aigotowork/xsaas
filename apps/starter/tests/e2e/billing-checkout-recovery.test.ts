/** @aiPurpose Browser SOURCE: local UI states plus a reusable real-Sandbox original-submission recovery journey. */
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { DEFAULT_MESSAGES } from "./auth-helpers";
import { clickHydratedLocator } from "./app-frame";
import { createPromotionBrowserActor, openPromotionPath, type PromotionBrowserActor } from "./promotion-workflow-helpers";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { canonical, targetKey } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import type { CheckoutLinkRecoveryCommand } from "@xsaas/saas-server/modules/billing/schemas/billing-checkout-recovery.ts";
import { checkoutRecoveryStorageKey, prepareCheckoutRecoveryDraft, readCheckoutRecoveryDraft } from "@xsaas/saas-server/modules/administration/billing/checkout-recovery/draft.ts";
import { recoveryBlock, savedCommand, type OriginalCheckoutRecovery } from "./billing-checkout-recovery-journey";

const copy = DEFAULT_MESSAGES.Client.Admin.Billing.CommerceConsole.checkoutRecovery;
const timeout = scaleE2ETimeout(10_000);
const STORAGE_PREFIX = "billing:checkout-link-recovery:";
const REASON = "Recover the verified original Checkout association";
let browser: Browser;
let context: BrowserContext | undefined;

beforeAll(async () => { browser = await chromium.launch({ headless: true }); });
afterEach(async () => { await context?.close(); context = undefined; });
afterAll(async () => { await browser?.close(); });

/** UI-state seed only: this test does not prove a provider-lost submission or Stripe recovery. */
test("local mount/refresh does not inspect; explicit no-anchor inspection stays unconfirmed", async () => {
  const f = await uiFixture();
  const actions: string[] = [];
  f.page.on("request", (request) => {
    const action = request.headers()["next-action"];
    if (action) {
      actions.push(action);
    }
  });
  await openPromotionPath({ page: f.page, pathname: f.pathname });
  const block = recoveryBlock({ page: f.page, purchaseId: f.original.purchaseId });
  await block.getByText(copy.verifiedOnly, { exact: true }).waitFor({ state: "visible", timeout });
  expect(actions.some((action) => action.endsWith("#inspectCheckoutRecoveryAction") || action.endsWith("#recoverCheckoutLinkAction"))).toBe(false);
  await clickHydratedLocator(block.getByRole("button", { name: copy.refreshLocal, exact: true }));
  await clickHydratedLocator(block.getByRole("button", { name: copy.inspect, exact: true }));
  await block.getByText(copy.reasons.no_owned_provider_anchor, { exact: true }).waitFor({ state: "visible", timeout });
  expect(await block.getByRole("button", { name: copy.recover, exact: true }).count()).toBe(0);
  expect(actions.filter((action) => action.endsWith("#recoverCheckoutLinkAction"))).toEqual([]);
});

test.each(["corrupt", "write_denied"] as const)("UI-state %s storage blocks original recovery POST", async (kind) => {
  const f = await uiFixture();
  await openPromotionPath({ page: f.page, pathname: f.pathname });
  const command = { purchaseId: f.original.purchaseId, target: f.original.target, sessionId: "cs_ui_state_only", requestKey: "ui-original-key", reason: REASON };
  await seedSavedCommand({ page: f.page, original: f.original, command, corrupt: kind === "corrupt" });
  if (kind === "write_denied") {
    await f.page.addInitScript((prefix) => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith(prefix)) {
          throw new DOMException("denied", "SecurityError");
        }
        original.call(this, key, value);
      };
    }, STORAGE_PREFIX);
  }
  let recoveries = 0;
  f.page.on("request", (request) => {
    if (request.headers()["next-action"]?.endsWith("#recoverCheckoutLinkAction")) {
      recoveries += 1;
    }
  });
  await f.page.reload();
  const block = recoveryBlock({ page: f.page, purchaseId: f.original.purchaseId });
  if (kind === "write_denied") {
    const replay = block.getByRole("button", { name: copy.replay, exact: true });
    await replay.waitFor({ state: "visible", timeout });
    await clickHydratedLocator(replay);
  }
  await block.getByText(copy.storageBlocked, { exact: true }).waitFor({ state: "visible", timeout });
  expect(recoveries).toBe(0);
  expect(await queryLocalD1({ sql: `SELECT count(*) FROM billing_commerce_request WHERE scopeKey='checkout-link-recovery' AND requestKey=${sqlStringLiteral(canonical([f.original.staffUserId, command.requestKey]))}` })).toBe("0");
});

test("UI-state saved original replay rechecks live staff after demotion", async () => {
  const f = await uiFixture();
  await openPromotionPath({ page: f.page, pathname: f.pathname });
  const command = { purchaseId: f.original.purchaseId, target: f.original.target, sessionId: "cs_ui_state_only", requestKey: "ui-original-key", reason: REASON };
  await seedSavedCommand({ page: f.page, original: f.original, command });
  await f.page.reload();
  const block = recoveryBlock({ page: f.page, purchaseId: f.original.purchaseId });
  await block.getByRole("button", { name: copy.replay, exact: true }).waitFor({ state: "visible", timeout });
  await queryLocalD1({ sql: `UPDATE user SET role='user' WHERE id=${sqlStringLiteral(f.original.staffUserId)}` });
  await clickHydratedLocator(block.getByRole("button", { name: copy.replay, exact: true }));
  await block.getByText(copy.unknown, { exact: true }).waitFor({ state: "visible", timeout });
  expect(await savedCommand({ page: f.page, original: f.original })).toEqual(command);
  expect(await queryLocalD1({ sql: `SELECT count(*) FROM billing_commerce_request WHERE scopeKey='checkout-link-recovery' AND requestKey=${sqlStringLiteral(canonical([f.original.staffUserId, command.requestKey]))}` })).toBe("0");
});

async function seedSavedCommand({ page, original, command, corrupt = false }: {
  page: Page; original: OriginalCheckoutRecovery; command: CheckoutLinkRecoveryCommand; corrupt?: boolean;
}) {
  const scope = { installation: new URL(page.url()).origin, staffUserId: original.staffUserId, purchaseId: original.purchaseId, target: original.target };
  const rows = new Map<string, string>();
  const storage = { getItem: (key: string) => rows.get(key) ?? null, setItem: (key: string, value: string) => { rows.set(key, value); } };
  expect(prepareCheckoutRecoveryDraft({ scope, storage, command }).kind).toBe("saved");
  expect(readCheckoutRecoveryDraft({ scope, storage }).kind).toBe("saved");
  await page.evaluate(({ key, value }) => sessionStorage.setItem(key, value), { key: checkoutRecoveryStorageKey(scope), value: corrupt ? "{corrupt" : rows.get(checkoutRecoveryStorageKey(scope))! });
}

async function uiFixture() {
  const actor: PromotionBrowserActor = await createPromotionBrowserActor({ browser, role: "admin" });
  context = actor.context;
  const id = `bp_ui_${crypto.randomUUID()}`;
  const target = { workspaceId: actor.workspaceId };
  const binding = { provider: "stripe", accountId: "acct_ui_state", mode: "test", productRef: { id: "ui-state", revision: 1 }, productId: "prod_ui_state", priceId: "price_ui_state", verifiedPrice: { currency: "usd", amountMinor: 100 } };
  const key = `ui-${crypto.randomUUID()}`;
  const payload = canonical({ target, productRef: binding.productRef, quantity: 1, actorId: actor.userId, requestKey: key, returnUrl: new URL("/dashboard", getE2ERuntimeEnv().E2E_BASE_URL).href });
  await queryLocalD1({ sql: `INSERT INTO billing_purchase(id,scopeKey,workspaceId,actorId,reason,requestKey,requestPayload,productId,productRevision,bindingSnapshot,quantity,provider,accountId,providerMode,status,createdAt,updatedAt)
    VALUES(${sqlStringLiteral(id)},${sqlStringLiteral(targetKey(target))},${sqlStringLiteral(actor.workspaceId)},${sqlStringLiteral(actor.userId)},'checkout',${sqlStringLiteral(key)},${sqlStringLiteral(payload)},'ui-state',1,${sqlStringLiteral(JSON.stringify(binding))},1,'stripe','acct_ui_state','test','pending',${Date.now()},${Date.now()})` });
  return { ...actor, pathname: `/admin/billing/purchases/${id}`, original: { purchaseId: id, target, sessionId: "cs_ui_state_only", admissionId: null, staffUserId: actor.userId } };
}
