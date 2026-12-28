/** @aiPurpose Exercise the same real library business through Product/Admin Vite roots and native cookie HTTP. */
import type { StandaloneFixture } from "../../../../tests/e2e/standalone/environment.mjs";
import { writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, inject, test } from "vitest";
import { chromium, type Browser, type Page } from "playwright";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { clientExampleMessages, clientSidebaruserMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { libraryTestAccounts } from "../fixtures/library-accounts.ts";
import { scaleE2ETimeout } from "./e2e-environment.mjs";
import { standaloneProbeSource } from "../../../../tests/e2e/standalone/hmr-probe.mjs";

const fixture: StandaloneFixture = inject("standalone");
let browser: Browser;
beforeAll(async () => { browser = await chromium.launch({ headless: true }); });
afterAll(async () => { await browser?.close(); });

test("standalone member persistence, live staff editing, native refusal, HMR and logout use the actual selected app", async () => {
  const expectedAppId = basename(resolve(dirname(fileURLToPath(import.meta.url)), "../.."));
  expect(fixture.applicationId).toBe(expectedAppId);
  const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientExampleMessages });
  const accountT = await getMessages({ locale: DEFAULT_LOCALE, module: clientSidebaruserMessages });
  const member = await browser.newContext();
  const staff = await browser.newContext();
  await member.tracing.start({ snapshots: true });
  await staff.tracing.start({ snapshots: true });
  const memberPage = await member.newPage();
  const staffPage = await staff.newPage();
  const errors: string[] = [];
  const frameworkRequests: string[] = [];
  for (const page of [memberPage, staffPage]) {
    page.setDefaultTimeout(scaleE2ETimeout(8_000));
    // Cold Vite module loading has its own navigation budget; controls keep the shorter deadline.
    page.setDefaultNavigationTimeout(scaleE2ETimeout(30_000));
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => {
      const url = new URL(request.url());
      const headers = request.headers();
      if ([fixture.origins.client, fixture.origins.admin].includes(url.origin) && (headers["next-action"] || headers.rsc || url.searchParams.has("_rsc"))) {
        frameworkRequests.push(request.url());
      }
    });
  }
  try {
    await memberPage.goto(`${fixture.origins.client}/dashboard/reading-list?standalone=1`);
    await memberPage.waitForURL((url) => url.origin === fixture.origins.client && url.pathname === "/sign-in");
    await signIn({ page: memberPage, account: libraryTestAccounts.member });
    await memberPage.getByRole("heading", { name: t.workspaceLibrary(), exact: true }).waitFor();
    await expectViteDocument({ page: memberPage, origin: fixture.origins.client });
    const workspaceId = await memberPage.getByLabel(t.workspace(), { exact: true }).inputValue();
    await memberPage.getByRole("button", { name: t.addEntry(), exact: true }).click();
    await memberPage.getByLabel(t.article(), { exact: true }).selectOption({ index: 1 });
    const note = `Standalone ${crypto.randomUUID()}`;
    await memberPage.getByLabel(t.note(), { exact: true }).fill(note);
    const created = rpcResponse({ page: memberPage, operation: "createExampleLibraryEntry" });
    await memberPage.getByRole("button", { name: t.save(), exact: true }).click();
    expect((await created).status()).toBe(200);
    await memberPage.getByText(note, { exact: true }).waitFor();
    await memberPage.reload();
    await memberPage.getByText(note, { exact: true }).waitFor();
    const denied = await member.request.post(`${fixture.origins.client}${BROWSER_RPC_BASE_PATH}/adminListExampleLibraryEntries`, { headers: { origin: fixture.origins.client }, data: { json: { workspaceId } } });
    expect(denied.status()).toBe(403);
    await expectHmr({ page: memberPage, surface: "client" });

    await staffPage.goto(`${fixture.origins.admin}/sign-in?redirect=%2Fadmin%2Flibrary`);
    await signIn({ page: staffPage, account: libraryTestAccounts.staff });
    await staffPage.getByRole("heading", { name: t.staffLibrary(), exact: true }).waitFor();
    await expectViteDocument({ page: staffPage, origin: fixture.origins.admin });
    await staffPage.getByLabel(t.workspaceId(), { exact: true }).fill(workspaceId);
    await staffPage.getByRole("button", { name: t.openWorkspace(), exact: true }).click();
    await staffPage.getByRole("listitem").filter({ has: staffPage.getByText(note, { exact: true }) }).getByRole("link", { name: t.edit(), exact: true }).click();
    await staffPage.getByLabel(t.note(), { exact: true }).waitFor();
    const deepLink = staffPage.url();
    await staffPage.reload();
    await staffPage.getByLabel(t.note(), { exact: true }).waitFor();
    expect(staffPage.url()).toBe(deepLink);
    const reviewed = `${note} reviewed`;
    await staffPage.getByLabel(t.note(), { exact: true }).fill(reviewed);
    const edited = rpcResponse({ page: staffPage, operation: "adminUpdateExampleLibraryEntry" });
    await staffPage.getByRole("button", { name: t.save(), exact: true }).click();
    expect((await edited).status()).toBe(200);
    await expect.poll(() => staffPage.getByRole("button", { name: t.save(), exact: true }).isDisabled()).toBe(true);
    await memberPage.reload();
    await memberPage.getByText(reviewed, { exact: true }).waitFor();
    const foreign = await staff.request.post(`${fixture.origins.admin}${BROWSER_RPC_BASE_PATH}/adminListExampleLibraryEntries`, { headers: { origin: "https://foreign.standalone.example.test" }, data: { json: { workspaceId } } });
    expect(foreign.status()).toBe(403);
    expect(await foreign.text()).not.toContain(reviewed);
    await expectHmr({ page: staffPage, surface: "admin" });
    await staffPage.getByRole("button", { name: accountT.account(), exact: false }).click();
    const signedOut = rpcResponse({ page: staffPage, operation: "signOut" });
    await staffPage.getByRole("menuitem", { name: accountT.logOut(), exact: true }).click();
    expect((await signedOut).status()).toBe(200);
    await staffPage.waitForURL((url) => url.pathname === "/");
    const session = await staff.request.get(`${fixture.origins.admin}/api/get-session`);
    expect(await session.json()).toMatchObject({ session: null });
    await staffPage.goto(deepLink);
    await staffPage.waitForURL((url) => url.pathname === "/sign-in");
    expect(errors).toEqual([]);
    expect(frameworkRequests).toEqual([]);
  } catch (error) {
    for (const [surface, context, page] of [["member", member, memberPage], ["staff", staff, staffPage]] as const) {
      await context.tracing.stop({ path: join(fixture.runRoot, `${surface}-failure.zip`) }).catch(() => undefined);
      console.error(JSON.stringify({ surface, url: page.url(), errors, page: await page.locator("body").innerText().catch(() => "unavailable") }));
    }
    throw error;
  } finally {
    await member.close();
    await staff.close();
  }
}, scaleE2ETimeout(60_000));

async function signIn({ page, account }: { page: Page; account: { email: string; password: string } }) {
  const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientExampleMessages });
  await page.getByLabel(t.email(), { exact: true }).fill(account.email);
  await page.getByLabel(t.password(), { exact: true }).fill(account.password);
  const response = rpcResponse({ page, operation: "signIn" });
  await page.getByRole("button", { name: t.signIn(), exact: true }).click();
  expect((await response).status()).toBe(200);
  await page.waitForURL((url) => url.pathname !== "/sign-in");
}

function rpcResponse({ page, operation }: { page: Page; operation: string }) {
  return page.waitForResponse((response) => new URL(response.url()).pathname === `${BROWSER_RPC_BASE_PATH}/${operation}` && response.request().method() === "POST");
}

async function expectViteDocument({ page, origin }: { page: Page; origin: string }) {
  expect(new URL(page.url()).origin).toBe(origin);
  expect(await page.locator("#root").count()).toBe(1);
  expect(await page.locator('script[type="module"][src="/dev/main.tsx"]').count()).toBe(1);
  expect(await page.locator('script[type="module"][src="/@vite/client"]').count()).toBe(1);
}

async function expectHmr({ page, surface }: { page: Page; surface: "client" | "admin" }) {
  const lifetime = crypto.randomUUID();
  const probe = fixture.hmr[surface];
  await page.evaluate((value) => { document.documentElement.dataset.standaloneDocument = value; }, lifetime);
  await page.addScriptTag({ url: new URL(probe.pathname, fixture.origins[surface]).href, type: "module" });
  await page.waitForFunction(() => document.documentElement.dataset.standaloneHmr === "initial");
  await writeFile(probe.path, standaloneProbeSource(lifetime));
  await page.waitForFunction((value) => document.documentElement.dataset.standaloneHmr === value, lifetime);
  expect(await page.evaluate(() => document.documentElement.dataset.standaloneDocument)).toBe(lifetime);
}
