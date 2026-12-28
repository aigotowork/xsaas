/** @aiPurpose Exercise the actual standalone Vite applications against native local D1/cookie HTTP. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, expect, inject, test } from "vitest";
import { chromium, type Browser, type BrowserContext, type Page, type Response } from "playwright";
import { ENABLED_LOCALES, DEFAULT_LOCALE, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { SESSION_COOKIE_NAME } from "@xsaas/app/config/constants.ts";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { standaloneProbeSource } from "../../../../tests/e2e/standalone/hmr-probe.mjs";
import type { StandaloneProbe } from "../../../../tests/e2e/standalone/environment.mjs";
import { scaleE2ETimeout } from "./e2e-environment.mjs";
import { SEEDED_ADMIN_EMAIL, SEEDED_MEMBER_EMAIL, SEEDED_USER_PASSWORD } from "./auth-helpers";

const fixture = inject("standalone");
const timeout = scaleE2ETimeout(8_000);
const navigationTimeout = scaleE2ETimeout(30_000);
const foreignOrigin = "https://foreign.standalone.example.test";
let browser: Browser;
let context: BrowserContext | undefined;
let page: Page | undefined;
let pageErrors: string[] = [];
let frameworkRequests: string[] = [];
let rpcRequests: string[] = [];

beforeAll(async () => {
  browser = await chromium.launch({ headless: true });
});

afterEach(async ({ task }) => {
  try {
    if (task.result?.state === "fail" && page) {
      const evidence = join(fixture.runRoot, "browser");
      await mkdir(evidence, { recursive: true });
      const name = task.name.replace(/[^a-zA-Z0-9-]/g, "-").slice(0, 100);
      await Promise.allSettled([
        page.screenshot({ path: join(evidence, `${name}.png`), fullPage: true }),
        page.locator("body").ariaSnapshot().then((value) => writeFile(join(evidence, `${name}.aria.txt`), value)),
      ]);
    }
    assert.deepEqual(pageErrors, [], "Standalone pages must not raise browser errors");
    assert.deepEqual(frameworkRequests, [], "Standalone navigation must not request framework data");
  } finally {
    await context?.close();
    context = undefined;
    page = undefined;
  }
});

afterAll(async () => {
  await browser?.close();
});

test.each(ENABLED_LOCALES)("product Vite %s authenticates, refreshes a private deep link and revokes its real session", async (locale) => {
  const current = await openBrowser(locale);
  const messages = await loadCatalog(locale);
  const sessionsPath = localizedPathname({ pathname: "/settings/sessions", locale });
  const deepLink = new URL(sessionsPath + "?standalone=1#session-list", fixture.origins.client).href;
  await current.goto(deepLink);
  await current.waitForURL((url) => url.origin === fixture.origins.client && url.pathname === localizedPathname({ pathname: "/sign-in", locale }), { timeout });
  await expectViteDocument({ page: current, origin: fixture.origins.client });
  expect(rpcRequests.filter((operation) => operation === "getMySessions")).toEqual([]);

  const firstSessions = current.waitForResponse((response) => isRpcResponse({ response, origin: fixture.origins.client, operation: "getMySessions" }));
  await submitPassword({ page: current, locale, email: SEEDED_MEMBER_EMAIL });
  expect((await firstSessions).status()).toBe(200);
  await current.waitForURL(deepLink, { timeout });
  await expectIdentity({ origin: fixture.origins.client, email: SEEDED_MEMBER_EMAIL });
  expect((await browserContext().cookies()).some((cookie) => cookie.name === SESSION_COOKIE_NAME && cookie.httpOnly)).toBe(true);

  const refreshedSessions = current.waitForResponse((response) => isRpcResponse({ response, origin: fixture.origins.client, operation: "getMySessions" }));
  await current.reload();
  expect((await refreshedSessions).status()).toBe(200);
  expect(current.url()).toBe(deepLink);
  await expectViteDocument({ page: current, origin: fixture.origins.client });
  await current.getByRole("button").filter({ hasText: SEEDED_MEMBER_EMAIL }).waitFor({ timeout });

  const maliciousLogout = await browserContext().request.post(`${fixture.origins.client}${BROWSER_RPC_BASE_PATH}/signOut`, {
    headers: { origin: foreignOrigin, "content-type": "application/json" }, data: "{",
  });
  expect(maliciousLogout.status()).toBe(403);
  await expectIdentity({ origin: fixture.origins.client, email: SEEDED_MEMBER_EMAIL });
  const staffDenied = await adminRead({ origin: fixture.origins.admin });
  expect(staffDenied.status()).toBe(403);

  if (locale === DEFAULT_LOCALE) {
    await expectHmrUpdate({ page: current, probe: fixture.hmr.client, origin: fixture.origins.client });
  }
  await current.getByRole("button").filter({ hasText: SEEDED_MEMBER_EMAIL }).click();
  const signedOut = current.waitForResponse((response) => isRpcResponse({ response, origin: fixture.origins.client, operation: "signOut" }));
  await current.getByRole("menuitem", { name: messages.Client.Sidebar.user.logOut, exact: true }).click();
  expect((await signedOut).status()).toBe(200);
  await current.waitForURL((url) => url.origin === fixture.origins.host && url.pathname === localizedPathname({ pathname: "/", locale }), { timeout: navigationTimeout });
  await expectIdentity({ origin: fixture.origins.client, email: null });
  const privateReadsBefore = rpcRequests.filter((operation) => operation === "getMySessions").length;
  await current.goto(deepLink);
  await current.waitForURL((url) => url.origin === fixture.origins.client && url.pathname === localizedPathname({ pathname: "/sign-in", locale }), { timeout });
  expect(rpcRequests.filter((operation) => operation === "getMySessions")).toHaveLength(privateReadsBefore);
});

test.each(ENABLED_LOCALES)("Admin Vite %s reads native staff data, preserves a detail deep link and rejects foreign Origin", async (locale) => {
  const current = await openBrowser(locale);
  const messages = await loadCatalog(locale);
  expect((await adminRead({ origin: fixture.origins.admin })).status()).toBe(401);
  const usersPath = localizedPathname({ pathname: "/admin", locale });
  const usersTarget = usersPath + "?" + new URLSearchParams({ email: SEEDED_MEMBER_EMAIL }) + "#customer-results";
  const usersUrl = new URL(usersTarget, fixture.origins.admin);
  const usersReads: Response[] = [];
  current.on("response", (response) => {
    if (isRpcResponse({ response, origin: fixture.origins.admin, operation: "getUsers" })) {
      usersReads.push(response);
    }
  });
  await openAdminSignIn({ page: current, locale, target: usersTarget });
  expect(usersReads).toHaveLength(0);
  const [returned] = await Promise.all([
    current.waitForResponse((response) => {
      const url = new URL(response.url());
      const request = response.request();
      return request.isNavigationRequest() && request.frame() === current.mainFrame()
        && url.origin === usersUrl.origin && url.pathname === usersUrl.pathname && url.search === usersUrl.search;
    }, { timeout: navigationTimeout }),
    submitPassword({ page: current, locale, email: SEEDED_ADMIN_EMAIL, origin: fixture.origins.host }),
  ]);
  expect(returned.status()).toBe(200);
  expect(await returned.finished()).toBeNull();
  await current.waitForURL(usersUrl.href, { timeout: navigationTimeout });
  await expect.poll(() => usersReads[0]?.status(), { timeout: navigationTimeout }).toBe(200);
  const [usersResponse] = usersReads;
  expect(await usersResponse.finished()).toBeNull();
  expect(usersReads).toHaveLength(1);
  await expectIdentity({ origin: fixture.origins.admin, email: SEEDED_ADMIN_EMAIL, role: "admin" });
  expect((await usersResponse.request().allHeaders()).origin).toBe(fixture.origins.admin);
  await expectViteDocument({ page: current, origin: fixture.origins.admin });
  await current.getByRole("heading", { name: messages.Client.Admin.Users.title, exact: true }).waitFor({ timeout });
  const member = current.getByRole("main").getByRole("link", { name: SEEDED_MEMBER_EMAIL, exact: true });
  await member.waitFor({ timeout });
  await member.click();
  await current.waitForURL((url) => url.origin === fixture.origins.admin && url.pathname.startsWith(localizedPathname({ pathname: "/admin/users/", locale })), { timeout });
  await current.getByText(messages.Client.Admin.Users.suspensionTitle, { exact: true }).waitFor({ timeout });
  const detailUrl = current.url();
  const detailRead = current.waitForResponse((response) => isRpcResponse({ response, origin: fixture.origins.admin, operation: "getAdminUserBanState" }));
  await current.reload();
  expect((await detailRead).status()).toBe(200);
  expect(current.url()).toBe(detailUrl);
  await expectViteDocument({ page: current, origin: fixture.origins.admin });
  await current.getByText(messages.Client.Admin.Users.suspensionTitle, { exact: true }).waitFor({ timeout });

  const rejected = await adminRead({ origin: foreignOrigin, endpointOrigin: fixture.origins.admin });
  expect(rejected.status()).toBe(403);
  expect(await rejected.text()).not.toContain(SEEDED_MEMBER_EMAIL);
  const accepted = await adminRead({ origin: fixture.origins.admin });
  expect(accepted.status()).toBe(200);
  expect(await accepted.json()).toMatchObject({ json: { users: expect.arrayContaining([expect.objectContaining({ email: SEEDED_MEMBER_EMAIL })]) } });
  await expectIdentity({ origin: fixture.origins.admin, email: SEEDED_ADMIN_EMAIL, role: "admin" });
  if (locale === DEFAULT_LOCALE) {
    await expectHmrUpdate({ page: current, probe: fixture.hmr.admin, origin: fixture.origins.admin });
  }

  await current.getByTitle(SEEDED_ADMIN_EMAIL, { exact: true }).click();
  const logout = current.waitForResponse((response) => isRpcResponse({ response, origin: fixture.origins.admin, operation: "signOut" }));
  await current.getByRole("menuitem", { name: messages.Client.Sidebar.user.logOut, exact: true }).click();
  expect((await logout).status()).toBe(200);
  await current.waitForURL((url) => url.origin === fixture.origins.host && url.pathname === localizedPathname({ pathname: "/", locale }), { timeout: navigationTimeout });
  await expectIdentity({ origin: fixture.origins.admin, email: null });
  expect((await adminRead({ origin: fixture.origins.admin })).status()).toBe(401);
  const target = new URL(detailUrl);
  const staffReads = rpcRequests.filter((operation) => operation === "getUsers" || operation === "getAdminUserBanState").length;
  await openAdminSignIn({ page: current, locale, target: target.pathname + target.search + target.hash });
  await submitPassword({ page: current, locale, email: SEEDED_MEMBER_EMAIL, origin: fixture.origins.host });
  await current.waitForURL((url) => url.origin === fixture.origins.host && url.pathname === localizedPathname({ pathname: "/", locale }), { timeout: navigationTimeout });
  expect(rpcRequests.filter((operation) => operation === "getUsers" || operation === "getAdminUserBanState")).toHaveLength(staffReads);
  const denied = await adminRead({ origin: fixture.origins.admin });
  expect(denied.status()).toBe(403);
  expect(await denied.text()).not.toContain(SEEDED_MEMBER_EMAIL);
});

async function openBrowser(locale: Locale): Promise<Page> {
  pageErrors = [];
  frameworkRequests = [];
  rpcRequests = [];
  context = await browser.newContext({ locale, viewport: { width: 1440, height: 1000 } });
  page = await context.newPage();
  page.setDefaultTimeout(timeout);
  page.setDefaultNavigationTimeout(navigationTimeout);
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      pageErrors.push(message.text());
    }
  });
  page.on("request", (request) => {
    const url = new URL(request.url());
    const headers = request.headers();
    const standaloneOrigin = url.origin === fixture.origins.client || url.origin === fixture.origins.admin;
    if (standaloneOrigin && (headers["next-action"] || headers.rsc || url.searchParams.has("_rsc"))) {
      frameworkRequests.push(url.pathname);
    }
    if (url.pathname.startsWith(BROWSER_RPC_BASE_PATH + "/")) {
      rpcRequests.push(url.pathname.slice(BROWSER_RPC_BASE_PATH.length + 1));
    }
  });
  return page;
}

async function openAdminSignIn({ page: current, locale, target }: { page: Page; locale: Locale; target: string }) {
  await current.goto(new URL(target, fixture.origins.admin).href, { waitUntil: "domcontentloaded" });
  const signIn = localizedPathname({ pathname: "/sign-in", locale });
  await current.waitForURL((url) => url.origin === fixture.origins.host && url.pathname === signIn, { timeout: navigationTimeout });
  const url = new URL(current.url());
  expect(url.searchParams.get("redirect")).toBe(target);
  expect(url.searchParams.get("standalone")).toBe("admin");
}

async function submitPassword({ page: current, locale, email, origin = fixture.origins.client }: { page: Page; locale: Locale; email: string; origin?: string }) {
  const messages = await loadCatalog(locale);
  const copy = messages.Client.Auth;
  await current.getByPlaceholder(copy.Common.emailPlaceholder, { exact: true }).fill(email);
  await current.getByPlaceholder(copy.Common.passwordPlaceholder, { exact: true }).fill(SEEDED_USER_PASSWORD);
  const signedIn = current.waitForResponse((response) => isRpcResponse({ response, origin, operation: "signIn" }));
  await current.getByRole("button", { name: copy.SignIn.signInWithPassword, exact: true }).click();
  const response = await signedIn;
  expect(response.status()).toBe(200);
  expect((await response.request().allHeaders()).origin).toBe(origin);
}

async function expectViteDocument({ page: current, origin }: { page: Page; origin: string }) {
  expect(new URL(current.url()).origin).toBe(origin);
  expect(await current.locator("#root").count()).toBe(1);
  expect(await current.locator('script[type="module"][src="/dev/main.tsx"]').count()).toBe(1);
  expect(await current.locator('script[type="module"][src="/@vite/client"]').count()).toBe(1);
}

function isRpcResponse({ response, origin, operation }: { response: Response; origin: string; operation: string }) {
  return response.request().method() === "POST" && response.url() === `${origin}${BROWSER_RPC_BASE_PATH}/${operation}`;
}

async function expectIdentity({ origin, email, role }: { origin: string; email: string | null; role?: string }) {
  const response = await browserContext().request.get(`${origin}/api/get-session`, { headers: { origin } });
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(await response.json()).toMatchObject(email === null ? { session: null } : { session: { user: { email, ...(role ? { role } : {}) } } });
}

function adminRead({ origin, endpointOrigin = origin }: { origin: string; endpointOrigin?: string }) {
  return browserContext().request.post(`${endpointOrigin}${BROWSER_RPC_BASE_PATH}/getUsers`, {
    headers: { origin }, data: { json: { page: 1, emailFilter: SEEDED_MEMBER_EMAIL } },
  });
}

async function expectHmrUpdate({ page: current, probe, origin }: { page: Page; probe: StandaloneProbe; origin: string }) {
  const lifetime = crypto.randomUUID();
  await current.evaluate((value) => { document.documentElement.dataset.standaloneDocument = value; }, lifetime);
  await current.addScriptTag({ url: new URL(probe.pathname, origin).href, type: "module" });
  await current.waitForFunction(() => document.documentElement.dataset.standaloneHmr === "initial", undefined, { timeout });
  await writeFile(probe.path, standaloneProbeSource(lifetime));
  await current.waitForFunction((value) => document.documentElement.dataset.standaloneHmr === value, lifetime, { timeout });
  expect(await current.evaluate(() => document.documentElement.dataset.standaloneDocument)).toBe(lifetime);
  expect(new URL(current.url()).origin).toBe(origin);
}

function browserContext(): BrowserContext {
  if (!context) {
    throw new Error("Open a standalone browser context before reading authenticated HTTP state.");
  }
  return context;
}
