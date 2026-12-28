/** @aiPurpose Drive real Promotion operator forms and independently read original reward asset evidence. */
import { expect } from "vitest";
import type { Browser, BrowserContext, Locator, Page } from "playwright";
import enUS from "antd/locale/en_US";
import esES from "antd/locale/es_ES";
import zhCN from "antd/locale/zh_CN";
import { SESSION_COOKIE_NAME } from "../../config/constants";
import { DEFAULT_LOCALE } from "../../config/i18n/config";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import type { PackageDefinition } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { PromotionConditions, PromotionRule } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { clickHydratedLocator, getAppCookie } from "./app-frame";
import { createVerifiedUserInLocalD1, DEFAULT_MESSAGES, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";

const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
const timeout = scaleE2ETimeout(10_000);
const admin = DEFAULT_MESSAGES.Client.Promotion.Admin;
const componentLocale = { en: enUS, es: esES, zh: zhCN }[DEFAULT_LOCALE];
const confirmText = componentLocale.Popconfirm?.okText;
const closeText = componentLocale.global?.close;
const FORM_DIAGNOSTICS = { timeoutMs: 1000, maximumMessages: 6, maximumTextLength: 300 };

/** @aiPurpose Bind one independent authenticated browser context to an actual personal owner. @aiUsage Only account fixtures are seeded; sign-in and personal workspace creation use the real app. */
export async function createPromotionBrowserActor({ browser, role = "user" }: { browser: Browser; role?: "admin" | "user" }): Promise<PromotionBrowserActor> {
  const email = `promotion-browser-${crypto.randomUUID()}@example.invalid`;
  await createVerifiedUserInLocalD1({ email, role });
  await signInWithPassword({ email, password: SEEDED_USER_PASSWORD });
  const session = await getAppCookie(SESSION_COOKIE_NAME);
  if (!session) {
    throw new Error("promotion_browser_session_missing");
  }
  const context = await browser.newContext();
  await context.addCookies([{ name: SESSION_COOKIE_NAME, value: session, url: baseUrl }]);
  const page = await context.newPage();
  page.setDefaultTimeout(timeout);
  const userId = await queryLocalD1({ sql: `SELECT id FROM user WHERE email=${sqlStringLiteral(email)}` });
  const workspaceId = await queryLocalD1({ sql: `SELECT id FROM team WHERE personalOwnerId=${sqlStringLiteral(userId)}` });
  expect(userId).not.toBe("");
  expect(workspaceId).not.toBe("");
  return { context, page, email, userId, workspaceId };
}

/** @aiPurpose Open a localized app path on an existing role context. @aiUsage Keeps cookies and browser retry drafts across navigation. */
export async function openPromotionPath({ page, pathname }: { page: Page; pathname: string }): Promise<void> {
  const url = new URL(localizedPathname({ pathname, locale: DEFAULT_LOCALE }), baseUrl);
  if (pathname !== "/admin/promotions") {
    await page.goto(url.href);
    return;
  }
  const deadline = Date.now() + timeout;
  await page.goto(url.href, { waitUntil: "domcontentloaded", timeout });
  if (new URL(page.url()).pathname !== url.pathname) {
    return;
  }
  const remainingMs = deadline - Date.now();
  if (remainingMs <= 0) {
    throw new Error("promotion_browser_navigation_deadline_exceeded");
  }
  await page.locator('[data-promotion-ready="true"]').waitFor({ state: "attached", timeout: remainingMs });
}

/** @aiPurpose Fill one visible label after React owns its input. @aiUsage Scope repeated operator fields to their actual dialog or panel. */
export async function fillPromotionField({ scope, label, value }: { scope: Page | Locator; label: string; value: string }): Promise<void> {
  const field = scope.getByLabel(label, { exact: true });
  await field.waitFor({ state: "visible", timeout });
  await expect.poll(() => field.evaluate((element) => Object.keys(element).some((key) => key.startsWith("__reactProps$"))), { timeout }).toBe(true);
  await field.fill(value);
  await expect.poll(() => field.inputValue(), { timeout }).toBe(value);
}

/** @aiPurpose Select a real AntD field option using its visible field label. @aiUsage The existing unassociated Select label requires a local Form.Item scope, never a global index. */
export async function selectPromotionOption({ page, scope, label, choice }: { page: Page; scope: Locator; label: string; choice: string }): Promise<void> {
  // The has locator runs inside each Form.Item, so it cannot include the dialog ancestor.
  const field = scope.locator(".ant-form-item").filter({ has: page.getByText(label, { exact: true }) }).locator(".ant-select-selector");
  // The selected label covers the readonly search input; the selector owns the opening mouse handler.
  await clickHydratedLocator(field);
  // AntD's virtual list uses separate offscreen ARIA options; click its visible translated option.
  await clickHydratedLocator(page.locator(".ant-select-dropdown:visible").getByText(choice, { exact: true }));
}

/** @aiPurpose Require the real successful preview and explain failures without exposing draft values. @aiUsage Keep each caller's existing deadline; diagnostics are bounded and retain the original failure as cause. */
export async function waitForPromotionPreview({ scope, timeoutMs }: { scope: Locator; timeoutMs: number }): Promise<void> {
  try {
    await scope.getByText(admin.previewValid, { exact: true }).waitFor({ state: "visible", timeout: timeoutMs });
  } catch (error) {
    const diagnostics = await readPromotionFormDiagnostics(scope);
    throw new Error(`promotion_browser_preview_failed: ${JSON.stringify(diagnostics)}`, { cause: error });
  }
}

/** @aiPurpose Distinguish validation, native refusal and stalled completion without exposing codes or identities. @aiUsage Only numeric submitted batch dates/caps and bounded feedback share the existing short diagnostic deadline. */
export async function readPromotionFormDiagnostics(scope: Locator) {
  return scope.evaluate((element, limits) => {
    const form = element.querySelector("form[data-promotion-preview-status], form[data-promotion-batch-status]");
    const submitted: unknown = JSON.parse(form?.getAttribute("data-promotion-batch-input") ?? "null");
    return {
      status: form?.getAttribute("data-promotion-preview-status") ?? form?.getAttribute("data-promotion-batch-status") ?? "missing",
      current: form?.getAttribute("data-promotion-preview-current") ?? "missing",
      outcome: form?.getAttribute("data-promotion-batch-outcome") ?? "missing",
      submitted,
      alerts: Array.from(element.querySelectorAll('[role="alert"]')).slice(0, limits.maximumMessages)
        .map((alert) => alert.textContent?.trim().slice(0, limits.maximumTextLength)),
      invalidFields: Array.from(element.querySelectorAll(".ant-form-item-has-error")).slice(0, limits.maximumMessages)
        .map((field) => field.querySelector("label")?.textContent?.trim().slice(0, limits.maximumTextLength)),
      feedback: Array.from(document.querySelectorAll(".ant-message-notice-content")).slice(0, limits.maximumMessages)
        .map((notice) => notice.textContent?.trim().slice(0, limits.maximumTextLength)),
    };
  }, FORM_DIAGNOSTICS, { timeout: FORM_DIAGNOSTICS.timeoutMs }).catch(() => ({ unavailable: true }));
}

/** @aiPurpose Configure, preview, persist, publish and activate a campaign through actual admin controls. @aiUsage Package comes from the configured Catalog; no campaign or code rows are seeded. */
export async function createPromotionViaUi({ page, packageDefinition, kind, quantity, occurrences, rolling = false, conditions, budgetUnits, onPersisted }: {
  page: Page; packageDefinition: PackageDefinition; kind: PromotionRule["kind"]; quantity: number; occurrences?: number; rolling?: boolean;
  conditions?: Pick<PromotionConditions, "registeredAfter" | "registeredBefore">; budgetUnits?: number;
  onPersisted: (campaign: BrowserPromotionCampaign) => void;
}): Promise<BrowserPromotionCampaign> {
  const key = `browser-${crypto.randomUUID()}`;
  const name = `PB-${kind}-${crypto.randomUUID()}`;
  await openPromotionPath({ page, pathname: "/admin/promotions" });
  await clickHydratedLocator(page.getByRole("button", { name: admin.newCampaign, exact: true }));
  const editor = page.getByRole("dialog", { name: admin.newCampaign, exact: true });
  await fillPromotionField({ scope: editor, label: admin.name, value: name });
  await fillPromotionField({ scope: editor, label: admin.startsUtc, value: new Date(Date.now() - 300_000).toISOString().slice(0, 16) });
  await fillPromotionField({ scope: editor, label: admin.endsUtc, value: new Date(Date.now() + 86_400_000).toISOString().slice(0, 16) });
  await fillPromotionField({ scope: editor, label: admin.budgetUnits, value: String(budgetUnits ?? quantity * (occurrences ?? 1) * 100) });
  if (kind === "check_in") {
    await fillPromotionField({ scope: editor, label: admin.userClaims, value: "30" });
  }
  await fillPromotionField({ scope: editor, label: admin.ruleKey, value: key });
  await selectPromotionOption({ page, scope: editor, label: admin.kind, choice: admin.kinds[kind] });
  if (conditions?.registeredAfter !== undefined) {
    await fillPromotionField({ scope: editor, label: admin.registeredAfter, value: new Date(conditions.registeredAfter).toISOString().slice(0, 16) });
  }
  if (conditions?.registeredBefore !== undefined) {
    await fillPromotionField({ scope: editor, label: admin.registeredBefore, value: new Date(conditions.registeredBefore).toISOString().slice(0, 16) });
  }
  await fillPromotionField({ scope: editor, label: admin.packageId, value: packageDefinition.id });
  await fillPromotionField({ scope: editor, label: admin.packageRevision, value: String(packageDefinition.revision) });
  await fillPromotionField({ scope: editor, label: admin.quantity, value: String(quantity) });
  await fillPromotionField({ scope: editor, label: admin.rewardBudgetUnits, value: String(quantity) });
  await fillPromotionField({ scope: editor, label: admin.validitySeconds, value: "172800" });
  if (kind === "check_in" && rolling) {
    await selectPromotionOption({ page, scope: editor, label: admin.checkInKind, choice: admin.rolling });
  }
  if (occurrences !== undefined) {
    const schedule = editor.locator(".ant-form-item").filter({ has: page.getByText(admin.finiteSchedule, { exact: true }) });
    await clickHydratedLocator(schedule.getByRole("switch"));
    await fillPromotionField({ scope: editor, label: admin.occurrences, value: String(occurrences) });
  }
  await clickHydratedLocator(editor.getByRole("button", { name: admin.preview, exact: true }));
  await waitForPromotionPreview({ scope: editor, timeoutMs: timeout });
  await clickHydratedLocator(editor.getByRole("button", { name: admin.saveDraft, exact: true }));
  await editor.waitFor({ state: "hidden", timeout });
  const identitySql = `SELECT campaignId FROM promotion_campaign WHERE json_extract(draft,'$.name')=${sqlStringLiteral(name)}`;
  await expect.poll(() => queryLocalD1({ sql: identitySql }), { timeout }).not.toBe("");
  const campaignId = await queryLocalD1({ sql: identitySql });
  const campaign = { campaignId, name, ruleKey: key };
  onPersisted(campaign);
  const row = page.getByRole("row").filter({ has: page.getByText(name, { exact: true }) });
  await clickHydratedLocator(row.getByRole("button", { name: admin.publish, exact: true }));
  await confirmPromotionAction({ page, title: admin.publishConfirm });
  await expect.poll(() => queryLocalD1({ sql: `SELECT activeRevision FROM promotion_campaign WHERE campaignId=${sqlStringLiteral(campaignId)}` }), { timeout }).toBe("1");
  await clickHydratedLocator(row.getByRole("button", { name: admin.activateSchedule, exact: true }));
  await confirmPromotionAction({ page, title: admin.activateConfirm });
  await expect.poll(() => queryLocalD1({ sql: `SELECT state FROM promotion_campaign WHERE campaignId=${sqlStringLiteral(campaignId)}` }), { timeout }).toBe("active");
  return campaign;
}

/** @aiPurpose End only this test's persisted campaign through its actual operator row. @aiUsage Register cleanup immediately after saving so failed publication cannot leave an active fixture. */
export async function endPromotionViaUi({ page, campaign }: { page: Page; campaign: BrowserPromotionCampaign }): Promise<void> {
  const sql = `SELECT state FROM promotion_campaign WHERE campaignId=${sqlStringLiteral(campaign.campaignId)}`;
  const state = await queryLocalD1({ sql });
  if (state === "draft" || state === "ended") {
    return;
  }
  await openPromotionPath({ page, pathname: "/admin/promotions" });
  const row = page.getByRole("row").filter({ has: page.getByText(campaign.name, { exact: true }) });
  await clickHydratedLocator(row.getByRole("button", { name: admin.end, exact: true }));
  await confirmPromotionAction({ page, title: admin.endConfirm });
  await expect.poll(() => queryLocalD1({ sql }), { timeout }).toBe("ended");
  for (const name of [admin.edit, admin.publish, admin.activateSchedule, admin.pause, admin.end]) {
    await expect.poll(() => row.getByRole("button", { name, exact: true }).isEnabled(), { timeout }).toBe(false);
  }
}

/** @aiPurpose Locate the exact expected operation without selecting an outgoing popup for another action. */
export function promotionConfirmation({ page, title }: { page: Page; title: string }): Locator {
  return page.getByRole("tooltip").filter({ has: page.getByText(title, { exact: true }) });
}

/** @aiPurpose Confirm one expected AntD operation popup. @aiUsage Callers supply the exact localized operation title; the OK label comes from AdminConsoleProvider's locale package. */
export async function confirmPromotionAction({ page, title }: { page: Page; title: string }): Promise<void> {
  if (typeof confirmText !== "string") {
    throw new Error("promotion_browser_confirmation_locale_missing");
  }
  await clickHydratedLocator(promotionConfirmation({ page, title }).getByRole("button", { name: confirmText, exact: true }));
}

/** @aiPurpose Close the exact operator drawer through its supported localized control. @aiUsage Escape depends on focus remaining within rc-drawer; retain the caller's existing hidden deadline. */
export async function closePromotionDrawer({ dialog, timeoutMs }: { dialog: Locator; timeoutMs: number }): Promise<void> {
  if (typeof closeText !== "string") {
    throw new Error("promotion_browser_close_locale_missing");
  }
  await clickHydratedLocator(dialog.getByRole("button", { name: closeText, exact: true }));
  await dialog.waitFor({ state: "hidden", timeout: timeoutMs });
}

/** @aiPurpose Recover one original admitted reward through the staff UI. @aiUsage Already delivered rewards are observed, never replaced by another grant. */
export async function deliverPromotionViaUi({ page, campaignId, userId, rewardId }: { page: Page; campaignId: string; userId: string; rewardId: string }): Promise<void> {
  await openPromotionPath({ page, pathname: "/admin/promotions" });
  await clickHydratedLocator(page.getByRole("tab", { name: admin.rewards, exact: true }));
  const panel = page.getByRole("tabpanel", { name: admin.rewards, exact: true });
  await fillPromotionField({ scope: panel, label: admin.campaignId, value: campaignId });
  await fillPromotionField({ scope: panel, label: admin.targetUserId, value: userId });
  await clickHydratedLocator(panel.getByRole("button", { name: admin.search, exact: true }));
  const row = panel.getByRole("row").filter({ has: page.getByText(rewardId, { exact: true }) });
  await row.waitFor({ state: "visible", timeout });
  const statusSql = `SELECT status FROM promotion_reward WHERE rewardId=${sqlStringLiteral(rewardId)}`;
  if (await queryLocalD1({ sql: statusSql }) !== "succeeded") {
    await clickHydratedLocator(row.getByRole("button", { name: admin.retryOriginal, exact: true }));
    await confirmPromotionAction({ page, title: admin.retryConfirm });
  }
  await expect.poll(() => queryLocalD1({ sql: statusSql }), { timeout }).toBe("succeeded");
}

/** @aiPurpose Assert one real credit reward retains its complete source chain and conserved ledger states. @aiUsage Requires a configured package with exactly one explicit credit effect, delivered by the app. */
export async function expectPromotionCreditEvidence({ rewardId, workspaceId, quantity, amountPerUnit }: { rewardId: string; workspaceId: string; quantity: number; amountPerUnit: number }): Promise<void> {
  const rows: CreditEvidence[] = JSON.parse(await queryLocalD1({ sql: `SELECT json_group_array(json_object(
    'fulfillmentId',f.id,'effectKey',f.effectKey,'fulfillmentState',f.status,'sourceKind',g.sourceKind,'sourceId',g.sourceId,
    'sourceKey',g.sourceKey,'sourceRecordId',s.sourceRecordId,'storedSourceKind',s.sourceKind,'storedSourceId',s.sourceId,
    'workspaceId',g.workspaceId,'bucketWorkspaceId',b.workspaceId,'grantAmount',g.amount,'grantExpiry',g.expiresAt,'bucketExpiry',b.expiresAt,
    'available',b.available,'held',b.held,'consumed',b.consumed,'expired',b.expired,'reversed',b.reversed,
    'ledgerAvailable',(SELECT COALESCE(SUM(availableDelta),0) FROM billing_ledger WHERE bucketId=b.bucketId),
    'ledgerHeld',(SELECT COALESCE(SUM(heldDelta),0) FROM billing_ledger WHERE bucketId=b.bucketId),
    'ledgerConsumed',(SELECT COALESCE(SUM(consumedDelta),0) FROM billing_ledger WHERE bucketId=b.bucketId),
    'ledgerExpired',(SELECT COALESCE(SUM(expiredDelta),0) FROM billing_ledger WHERE bucketId=b.bucketId),
    'ledgerReversed',(SELECT COALESCE(SUM(reversedDelta),0) FROM billing_ledger WHERE bucketId=b.bucketId),
    'unlinkedEvents',(SELECT COUNT(*) FROM billing_ledger l LEFT JOIN billing_event e ON e.eventId=l.eventId WHERE l.bucketId=b.bucketId AND (e.eventId IS NULL OR e.workspaceId<>b.workspaceId))
    )) FROM billing_fulfillment f JOIN billing_grant g ON g.grantId=f.grantId
    JOIN billing_source s ON s.sourceRecordId=g.sourceRecordId JOIN billing_bucket b ON b.grantId=g.grantId
    WHERE f.sourceKind='promotion' AND f.sourceId=${sqlStringLiteral(rewardId)}` }));
  expect(rows).toHaveLength(1);
  const row = rows[0];
  expect(row).toMatchObject({ fulfillmentState: "succeeded", sourceKind: "promotion", sourceId: rewardId,
    storedSourceKind: "promotion", storedSourceId: rewardId, workspaceId, bucketWorkspaceId: workspaceId,
    grantAmount: quantity * amountPerUnit, available: quantity * amountPerUnit, held: 0, consumed: 0, expired: 0, reversed: 0, unlinkedEvents: 0 });
  expect(row.sourceRecordId).not.toBe("");
  expect(row.sourceKey).toBe(row.effectKey);
  expect(row.grantExpiry).toBe(row.bucketExpiry);
  expect(row.grantExpiry).toBeGreaterThan(Date.now());
  expect(row.available + row.held + row.consumed + row.expired + row.reversed).toBe(row.grantAmount);
  expect([row.available, row.held, row.consumed, row.expired, row.reversed]).toEqual([row.ledgerAvailable, row.ledgerHeld, row.ledgerConsumed, row.ledgerExpired, row.ledgerReversed]);
  expect(JSON.parse(await queryLocalD1({ sql: `SELECT fulfillmentIds FROM promotion_reward WHERE rewardId=${sqlStringLiteral(rewardId)}` }))).toEqual([row.fulfillmentId]);
}

export interface PromotionBrowserActor { context: BrowserContext; page: Page; email: string; userId: string; workspaceId: string }
export interface BrowserPromotionCampaign { campaignId: string; name: string; ruleKey: string }
interface CreditEvidence {
  fulfillmentId: string; effectKey: string; sourceRecordId: string; sourceKey: string;
  grantAmount: number; grantExpiry: number; bucketExpiry: number; available: number; held: number; consumed: number; expired: number; reversed: number;
  ledgerAvailable: number; ledgerHeld: number; ledgerConsumed: number; ledgerExpired: number; ledgerReversed: number;
}
