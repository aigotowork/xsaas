import { chromium, type Browser, type BrowserContext, type Page, type Route } from "playwright";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientExampleMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { SITE_NAME } from "@xsaas/app/config/constants.ts";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { StandardRPCJsonSerializer, StandardRPCSerializer } from "@orpc/client/standard";
import { browserRpcSerialization } from "@xsaas/saas-server/contracts/browser-rpc-serialization.ts";
import { workspaceLibraryContract, type LibraryItem } from "@xsaas/app/contracts/workspace-library.ts";
import { assertAccessibility } from "../../../../tools/accessibility/axe.ts";
import { libraryTestAccounts } from "../fixtures/library-accounts.ts";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";

const baseURL = getE2ERuntimeEnv().E2E_BASE_URL;
let browser: Browser;

beforeAll(async () => { browser = await chromium.launch({ headless: true }); });
afterAll(async () => { await browser?.close(); });

test("a real member saves, edits and deletes one durable workspace article", async () => {
  const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientExampleMessages });
  const context = await browser.newContext({ baseURL });
  await context.tracing.start({ snapshots: true });
  const page = await context.newPage();
  const contentControl = await controlLibraryContent({ page });
  page.setDefaultTimeout(scaleE2ETimeout(10_000));
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto("/dashboard/reading-list", { waitUntil: "domcontentloaded" });
    await page.waitForURL((url) => url.pathname === "/sign-in");
    expect(new URL(page.url()).searchParams.get("redirect")).toBe("/dashboard/reading-list");
    await signIn({ page, account: libraryTestAccounts.member });
    await page.getByRole("heading", { name: t.workspaceLibrary(), exact: true }).waitFor();
    await page.getByRole("button", { name: t.addEntry(), exact: true }).click();
    const articleSelect = page.getByLabel(t.article(), { exact: true });
    await articleSelect.selectOption({ index: 1 });
    const note = `Library note ${crypto.randomUUID()}`;
    await page.getByLabel(t.note(), { exact: true }).fill(note);
    const createResponse = operationResponse({ page, operationId: "createExampleLibraryEntry" });
    await page.getByRole("button", { name: t.save(), exact: true }).click();
    expect((await createResponse).status()).toBe(200);
    await page.getByText(note, { exact: true }).waitFor();
    const row = page.getByRole("listitem").filter({ has: page.getByText(note, { exact: true }) });
    const articleTitle = await row.getByRole("link").first().innerText();
    expect(await row.getByRole("link", { name: articleTitle, exact: true }).getAttribute("href")).toBeTruthy();
    contentControl.setContent({ state: "unresolved" });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByText(note, { exact: true }).waitFor();
    await row.getByText(t.referenceUnresolved(), { exact: true }).waitFor();
    expect(await row.getByRole("link", { name: articleTitle, exact: true }).count()).toBe(0);
    expect(await row.getByText(t.referenceUnavailable(), { exact: true }).count()).toBe(0);
    await row.getByText(t.revision({ revision: 1 }), { exact: true }).waitFor();
    await page.getByRole("listitem").filter({ has: page.getByText(note, { exact: true }) }).getByRole("link", { name: t.edit(), exact: true }).click();
    const editorUrl = page.url();
    await page.getByText(t.referenceUnresolved(), { exact: true }).waitFor();
    expect(await page.getByRole("link", { name: articleTitle, exact: true }).count()).toBe(0);
    expect(await page.title()).toBe(SITE_NAME);
    await assertAccessibility({ page, label: "member notes with unresolved article information" });
    await page.getByLabel(t.note(), { exact: true }).fill(`${note} unsaved`);
    const historyConfirmation = page.waitForEvent("dialog");
    await page.evaluate(() => window.history.back());
    await (await historyConfirmation).dismiss();
    await expect.poll(() => page.url()).toBe(editorUrl);
    expect(await page.getByLabel(t.note(), { exact: true }).inputValue()).toBe(`${note} unsaved`);
    const linkConfirmation = page.waitForEvent("dialog");
    const backClick = page.getByRole("link", { name: t.back(), exact: true }).click();
    await (await linkConfirmation).dismiss();
    await backClick;
    expect(page.url()).toBe(editorUrl);
    expect(await page.getByLabel(t.note(), { exact: true }).inputValue()).toBe(`${note} unsaved`);
    await page.getByLabel(t.note(), { exact: true }).fill(`${note} edited`);
    const updateResponse = operationResponse({ page, operationId: "updateExampleLibraryEntry" });
    await page.getByRole("button", { name: t.save(), exact: true }).click();
    expect((await updateResponse).status()).toBe(200);
    await expect.poll(() => page.getByRole("button", { name: t.save(), exact: true }).isDisabled()).toBe(true);
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect.poll(() => page.getByLabel(t.note(), { exact: true }).inputValue()).toBe(`${note} edited`);
    const uncertainNote = `${note} response lost`;
    const updatePattern = `**${BROWSER_RPC_BASE_PATH}/updateExampleLibraryEntry`;
    let droppedUpdates = 0;
    let droppedUpdateStatus: number | string | undefined;
    await page.route(updatePattern, async (route) => {
      droppedUpdates += 1;
      droppedUpdateStatus = await observeDroppedResponse({ route });
    });
    await page.getByLabel(t.note(), { exact: true }).fill(uncertainNote);
    await page.getByRole("button", { name: t.save(), exact: true }).click();
    await page.getByText(t.mutationUnknown(), { exact: true }).waitFor();
    expect(droppedUpdateStatus).toBe(200);
    expect(await page.getByLabel(t.note(), { exact: true }).inputValue()).toBe(uncertainNote);
    expect(await page.getByRole("button", { name: t.save(), exact: true }).isDisabled()).toBe(true);
    expect(await page.getByRole("button", { name: t.delete(), exact: true }).isDisabled()).toBe(true);
    await page.getByRole("button", { name: t.checkCurrent(), exact: true }).click();
    await page.getByRole("heading", { name: t.currentNotes(), exact: true }).waitFor();
    await page.getByText(uncertainNote, { exact: true }).waitFor();
    await page.getByText(t.revision({ revision: 3 }), { exact: true }).waitFor();
    expect(await page.getByText(t.referenceUnresolved(), { exact: true }).count()).toBe(2);
    expect(await page.getByRole("link", { name: articleTitle, exact: true }).count()).toBe(0);
    expect(droppedUpdates).toBe(1);
    contentControl.setContent({ state: "unavailable" });
    await page.getByRole("button", { name: t.checkCurrent(), exact: true }).click();
    await page.getByText(t.referenceUnavailable(), { exact: true }).waitFor();
    expect(droppedUpdates).toBe(1);
    page.once("dialog", (dialog) => { void dialog.accept(); });
    await page.getByRole("button", { name: t.reloadEntry(), exact: true }).click();
    await expect.poll(() => page.getByRole("button", { name: t.delete(), exact: true }).isEnabled()).toBe(true);
    expect(droppedUpdates).toBe(1);
    await page.getByText(t.referenceUnavailable(), { exact: true }).waitFor();
    expect(await page.getByText(t.referenceUnresolved(), { exact: true }).count()).toBe(0);
    await page.unroute(updatePattern);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByText(t.referenceUnavailable(), { exact: true }).waitFor();
    expect(await page.getByLabel(t.note(), { exact: true }).inputValue()).toBe(uncertainNote);
    expect(await page.getByRole("link", { name: articleTitle, exact: true }).count()).toBe(0);
    page.once("dialog", (dialog) => { void dialog.accept(); });
    const deleteResponse = operationResponse({ page, operationId: "deleteExampleLibraryEntry" });
    await page.getByRole("button", { name: t.delete(), exact: true }).click();
    expect((await deleteResponse).status()).toBe(200);
    await page.locator('p[role="status"]').filter({ hasText: t.deleted() }).waitFor();
    await page.getByRole("link", { name: t.back(), exact: true }).click();
    await page.getByText(t.entriesEmpty(), { exact: true }).waitFor();
    await page.getByRole("button", { name: t.signOut(), exact: true }).click();
    await page.waitForURL((url) => url.pathname === "/");
    await page.goto("/dashboard/reading-list");
    await page.waitForURL((url) => url.pathname === "/sign-in");
    expect(errors).toEqual([]);
  } catch (error) {
    await context.tracing.stop({ path: join(dirname(getE2ERuntimeEnv().E2E_PREVIEW_LOG_FILE), "workspace-member-failure.zip") }).catch(() => undefined);
    console.error(JSON.stringify({ scenario: "member", url: page.url(), errors, page: await page.locator("body").innerText().catch(() => "unavailable") }));
    throw error;
  } finally {
    await closeRoutedContext({ context });
  }
}, scaleE2ETimeout(60_000));

test("the actual AdminApp rejects a member and persists staff edits and deletion in the member's workspace", async () => {
  const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientExampleMessages });
  const memberContext = await browser.newContext({ baseURL });
  const staffContext = await browser.newContext({ baseURL });
  await memberContext.tracing.start({ snapshots: true });
  await staffContext.tracing.start({ snapshots: true });
  try {
    const memberPage = await memberContext.newPage();
    const memberContentControl = await controlLibraryContent({ page: memberPage });
    await memberPage.goto("/sign-in");
    await signIn({ page: memberPage, account: libraryTestAccounts.other });
    const workspaceId = await memberPage.getByLabel(t.workspace(), { exact: true }).inputValue();
    expect(workspaceId).not.toBe("");
    await memberPage.getByRole("button", { name: t.addEntry(), exact: true }).click();
    await memberPage.getByLabel(t.article(), { exact: true }).selectOption({ index: 1 });
    const note = `Staff review ${crypto.randomUUID()}`;
    await memberPage.getByLabel(t.note(), { exact: true }).fill(note);
    const created = operationResponse({ page: memberPage, operationId: "createExampleLibraryEntry" });
    await memberPage.getByRole("button", { name: t.save(), exact: true }).click();
    expect((await created).status()).toBe(200);
    await memberPage.getByText(note, { exact: true }).waitFor();
    await memberPage.goto("/admin/library");
    await memberPage.waitForURL((url) => url.pathname === "/");
    const staffPage = await staffContext.newPage();
    const staffContentControl = await controlLibraryContent({ page: staffPage });
    await staffPage.goto("/sign-in?redirect=%2Fadmin%2Flibrary");
    await signIn({ page: staffPage, account: libraryTestAccounts.staff });
    await staffPage.getByRole("heading", { name: t.staffLibrary(), exact: true }).waitFor();
    await staffPage.getByLabel(t.workspaceId(), { exact: true }).waitFor();
    await staffPage.reload({ waitUntil: "domcontentloaded" });
    await staffPage.getByRole("heading", { name: t.staffLibrary(), exact: true }).waitFor();
    await staffPage.getByLabel(t.workspaceId(), { exact: true }).fill(workspaceId);
    await staffPage.getByRole("button", { name: t.openWorkspace(), exact: true }).click();
    const staffRow = staffPage.getByRole("listitem").filter({ has: staffPage.getByText(note, { exact: true }) });
    await staffRow.getByText(note, { exact: true }).waitFor();
    const articleTitle = await staffRow.getByRole("link").first().innerText();
    expect(await staffRow.getByRole("link", { name: articleTitle, exact: true }).getAttribute("href")).toBeTruthy();
    staffContentControl.setContent({ state: "unresolved" });
    await staffPage.getByRole("button", { name: t.refresh(), exact: true }).click();
    await staffRow.getByText(t.referenceUnresolved(), { exact: true }).waitFor();
    expect(await staffRow.getByRole("link", { name: articleTitle, exact: true }).count()).toBe(0);
    await staffRow.getByText(t.revision({ revision: 1 }), { exact: true }).waitFor();
    await staffPage.getByRole("listitem").filter({ has: staffPage.getByText(note, { exact: true }) }).getByRole("link", { name: t.edit(), exact: true }).click();
    const reviewedNote = `${note} reviewed`;
    await staffPage.getByText(t.referenceUnresolved(), { exact: true }).waitFor();
    await staffPage.getByLabel(t.note(), { exact: true }).fill(reviewedNote);
    const staffEditorUrl = staffPage.url();
    await staffPage.getByLabel(t.workspaceId(), { exact: true }).fill(crypto.randomUUID());
    const workspaceConfirmation = staffPage.waitForEvent("dialog");
    const workspaceClick = staffPage.getByRole("button", { name: t.openWorkspace(), exact: true }).click();
    await (await workspaceConfirmation).dismiss();
    await workspaceClick;
    expect(staffPage.url()).toBe(staffEditorUrl);
    expect(await staffPage.getByLabel(t.note(), { exact: true }).inputValue()).toBe(reviewedNote);
    const edited = operationResponse({ page: staffPage, operationId: "adminUpdateExampleLibraryEntry" });
    await staffPage.getByRole("button", { name: t.save(), exact: true }).click();
    expect((await edited).status()).toBe(200);
    await expect.poll(() => staffPage.getByRole("button", { name: t.save(), exact: true }).isDisabled()).toBe(true);
    await staffPage.getByRole("button", { name: t.checkCurrent(), exact: true }).click();
    await staffPage.getByRole("heading", { name: t.currentNotes(), exact: true }).waitFor();
    await staffPage.getByText(reviewedNote, { exact: true }).waitFor();
    expect(await staffPage.getByText(t.referenceUnresolved(), { exact: true }).count()).toBe(2);
    expect(await staffPage.getByRole("link", { name: articleTitle, exact: true }).count()).toBe(0);
    memberContentControl.setContent({ state: "unresolved" });
    await memberPage.goto(`/dashboard/reading-list?${new URLSearchParams({ workspace: workspaceId })}`);
    await memberPage.getByText(reviewedNote, { exact: true }).waitFor();
    await memberPage.getByText(t.referenceUnresolved(), { exact: true }).waitFor();
    memberContentControl.setContent({ state: "unavailable" });
    await memberPage.reload({ waitUntil: "domcontentloaded" });
    await memberPage.getByText(t.referenceUnavailable(), { exact: true }).waitFor();
    expect(await memberPage.getByRole("link", { name: articleTitle, exact: true }).count()).toBe(0);
    staffContentControl.setContent({ state: "unavailable" });
    await staffPage.reload({ waitUntil: "domcontentloaded" });
    await staffPage.getByText(t.referenceUnavailable(), { exact: true }).waitFor();
    expect(await staffPage.getByLabel(t.note(), { exact: true }).inputValue()).toBe(reviewedNote);
    expect(await staffPage.getByRole("link", { name: articleTitle, exact: true }).count()).toBe(0);
    staffPage.once("dialog", (dialog) => { void dialog.accept(); });
    const removed = operationResponse({ page: staffPage, operationId: "adminDeleteExampleLibraryEntry" });
    await staffPage.getByRole("button", { name: t.delete(), exact: true }).click();
    expect((await removed).status()).toBe(200);
    await memberPage.reload({ waitUntil: "domcontentloaded" });
    await memberPage.getByText(t.entriesEmpty(), { exact: true }).waitFor();
  } catch (error) {
    await memberContext.tracing.stop({ path: join(dirname(getE2ERuntimeEnv().E2E_PREVIEW_LOG_FILE), "workspace-staff-member-failure.zip") }).catch(() => undefined);
    await staffContext.tracing.stop({ path: join(dirname(getE2ERuntimeEnv().E2E_PREVIEW_LOG_FILE), "workspace-staff-failure.zip") }).catch(() => undefined);
    for (const page of [...memberContext.pages(), ...staffContext.pages()]) {
      console.error(JSON.stringify({ scenario: "staff", url: page.url(), page: await page.locator("body").innerText().catch(() => "unavailable") }));
    }
    throw error;
  } finally {
    await closeRoutedContext({ context: memberContext });
    await closeRoutedContext({ context: staffContext });
  }
}, scaleE2ETimeout(60_000));

test("an uncertain real create remains recoverable when article choices fail and metadata cannot be resolved", async () => {
  const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientExampleMessages });
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  await context.tracing.start({ snapshots: true });
  const page = await context.newPage();
  page.setDefaultTimeout(scaleE2ETimeout(10_000));
  const contentControl = await controlLibraryContent({ page });
  const createPattern = `**${BROWSER_RPC_BASE_PATH}/createExampleLibraryEntry`;
  const choicesPattern = `**${BROWSER_RPC_BASE_PATH}/getExampleLibraryChoices`;
  let submittedCreates = 0;
  let droppedCreateStatus: number | string | undefined;
  try {
    await page.goto("/sign-in");
    await signIn({ page, account: libraryTestAccounts.recovery });
    await page.route(choicesPattern, (route) => route.abort("failed"));
    await page.getByRole("button", { name: t.addEntry(), exact: true }).click();
    const choicesFailure = page.getByRole("alert").filter({ has: page.getByRole("button", { name: t.refresh(), exact: true }) });
    await choicesFailure.waitFor();
    expect(await page.getByLabel(t.article(), { exact: true }).count()).toBe(0);
    expect(await page.getByText(t.empty(), { exact: true }).count()).toBe(0);
    expect(await page.getByRole("button", { name: t.save(), exact: true }).count()).toBe(0);
    expect(await choicesFailure.getByRole("button", { name: t.cancel(), exact: true }).isEnabled()).toBe(true);
    await page.unroute(choicesPattern);
    await choicesFailure.getByRole("button", { name: t.refresh(), exact: true }).click();
    const articleSelect = page.getByLabel(t.article(), { exact: true });
    await articleSelect.selectOption({ index: 1 });
    const articleTitle = await articleSelect.locator("option:checked").innerText();
    const note = `Uncertain create ${crypto.randomUUID()}`;
    await page.getByLabel(t.note(), { exact: true }).fill(note);
    await page.route(createPattern, async (route) => {
      submittedCreates += 1;
      droppedCreateStatus = await observeDroppedResponse({ route });
    });
    await page.getByRole("button", { name: t.save(), exact: true }).click();
    await page.getByText(t.mutationUnknown(), { exact: true }).waitFor();
    expect(droppedCreateStatus).toBe(200);
    expect(submittedCreates).toBe(1);
    contentControl.setContent({ state: "unresolved" });
    await page.route(choicesPattern, (route) => route.abort("failed"));
    await page.getByRole("button", { name: t.refresh(), exact: true }).click();
    await page.getByRole("alert").filter({ has: page.getByRole("button", { name: t.refresh(), exact: true }) }).waitFor();
    expect(await page.getByLabel(t.article(), { exact: true }).count()).toBe(0);
    expect(await page.getByText(t.empty(), { exact: true }).count()).toBe(0);
    expect(await page.getByLabel(t.note(), { exact: true }).inputValue()).toBe(note);
    expect(await page.getByRole("button", { name: t.save(), exact: true }).isDisabled()).toBe(true);
    const checked = operationResponse({ page, operationId: "findExampleSavedReference" });
    await page.getByRole("button", { name: t.checkCurrent(), exact: true }).click();
    expect((await checked).status()).toBe(200);
    await page.getByRole("heading", { name: t.currentNotes(), exact: true }).waitFor();
    // List and recovery snapshots both use real stored notes; only metadata is controlled.
    await expect.poll(() => page.getByText(note, { exact: true }).count()).toBe(2);
    expect(await page.getByRole("link", { name: articleTitle, exact: true }).count()).toBe(0);
    expect(await page.getByText(t.referenceUnavailable(), { exact: true }).count()).toBe(0);
    expect(submittedCreates).toBe(1);
    expect(await page.title()).toBe(SITE_NAME);
    await assertAccessibility({ page, label: "mobile uncertain creation with failed article choices" });
    const recovery = page.getByRole("heading", { name: t.currentNotes(), exact: true }).locator("..");
    await recovery.getByText(t.referenceUnresolved(), { exact: true }).waitFor();
    await recovery.getByText(t.revision({ revision: 1 }), { exact: true }).waitFor();
    page.once("dialog", (dialog) => { void dialog.accept(); });
    await recovery.getByRole("link", { name: t.edit(), exact: true }).click();
    await expect.poll(() => page.getByLabel(t.note(), { exact: true }).inputValue()).toBe(note);
    expect(await page.getByRole("button", { name: t.delete(), exact: true }).isEnabled()).toBe(true);
    expect(submittedCreates).toBe(1);
    await page.unroute(createPattern);
    await page.unroute(choicesPattern);
    page.once("dialog", (dialog) => { void dialog.accept(); });
    const removed = operationResponse({ page, operationId: "deleteExampleLibraryEntry" });
    await page.getByRole("button", { name: t.delete(), exact: true }).click();
    expect((await removed).status()).toBe(200);
    await page.locator('p[role="status"]').filter({ hasText: t.deleted() }).waitFor();
  } catch (error) {
    await context.tracing.stop({ path: join(dirname(getE2ERuntimeEnv().E2E_PREVIEW_LOG_FILE), "workspace-create-recovery-failure.zip") }).catch(() => undefined);
    console.error(JSON.stringify({ scenario: "create-recovery", url: page.url(), submittedCreates, page: await page.locator("body").innerText().catch(() => "unavailable") }));
    throw error;
  } finally {
    await closeRoutedContext({ context });
  }
}, scaleE2ETimeout(60_000));

/** Drain native read interceptors before their request context is disposed. */
async function closeRoutedContext({ context }: { context: BrowserContext }) {
  for (const page of context.pages()) {
    await page.unrouteAll({ behavior: "wait" });
  }
  await context.close();
}

/** Complete interception before the main test asserts the genuine server outcome. */
async function observeDroppedResponse({ route }: { route: Route }): Promise<number | string> {
  const outcome = await route.fetch().then((response) => response.status(), (error: unknown) => String(error));
  await route.abort("failed");
  return outcome;
}

/** Change only article resolution on genuine native reads; CRUD always reaches the Worker. */
async function controlLibraryContent({ page }: { page: Page }) {
  const codec = new StandardRPCSerializer(new StandardRPCJsonSerializer(browserRpcSerialization));
  const pageSchema = workspaceLibraryContract.listExampleLibraryEntries["~orpc"].outputSchema;
  const entrySchema = workspaceLibraryContract.getExampleLibraryEntry["~orpc"].outputSchema;
  const referenceSchema = workspaceLibraryContract.findExampleSavedReference["~orpc"].outputSchema;
  if (!pageSchema || !entrySchema || !referenceSchema) {
    throw new Error("Library reads must declare their native output schemas");
  }
  const listPaths = new Set(["listExampleLibraryEntries", "adminListExampleLibraryEntries"].map((operationId) => `${BROWSER_RPC_BASE_PATH}/${operationId}`));
  const detailPaths = new Set(["getExampleLibraryEntry", "adminGetExampleLibraryEntry"].map((operationId) => `${BROWSER_RPC_BASE_PATH}/${operationId}`));
  const lookupPath = `${BROWSER_RPC_BASE_PATH}/findExampleSavedReference`;
  let content: LibraryItem["content"] | undefined;
  await page.route((url) => listPaths.has(url.pathname) || detailPaths.has(url.pathname) || url.pathname === lookupPath, async (route) => {
    const observedContent = content;
    if (!observedContent) {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    if (!response.ok()) {
      await route.fulfill({ response });
      return;
    }
    const data = codec.deserialize(await response.json());
    const pathname = new URL(route.request().url()).pathname;
    if (listPaths.has(pathname)) {
      const pageData = pageSchema.parse(data);
      await route.fulfill({ response, json: codec.serialize({ ...pageData, items: pageData.items.map((entry) => ({ ...entry, content: observedContent })) }) });
      return;
    }
    const entry = pathname === lookupPath
      ? referenceSchema.parse(data)
      : entrySchema.parse(data);
    await route.fulfill({ response, json: codec.serialize(entry ? { ...entry, content: observedContent } : entry) });
  });
  return { setContent(next: LibraryItem["content"]) { content = next; } };
}

async function signIn({ page, account }: { page: Page; account: { email: string; password: string } }) {
  const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientExampleMessages });
  await page.getByLabel(t.email(), { exact: true }).fill(account.email);
  await page.getByLabel(t.password(), { exact: true }).fill(account.password);
  await page.getByRole("button", { name: t.signIn(), exact: true }).click();
  await page.waitForURL((url) => url.pathname !== "/sign-in");
}

function operationResponse({ page, operationId }: { page: Page; operationId: string }) {
  return page.waitForResponse((response) => new URL(response.url()).pathname === `${BROWSER_RPC_BASE_PATH}/${operationId}` && response.request().method() === "POST");
}
