/** @aiPurpose Exercise administration navigation, responsive focus and locale continuity in the production build. */
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";

import { ADMIN_API_BASE_PATH, API_AUTH_DOCS_PATH, API_DOCS_PATH, REDIRECT_AFTER_SIGN_IN, SESSION_COOKIE_NAME } from "@xsaas/app/config/constants.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES, LOCALE_LABELS, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { clickHydratedLocator, getAppCookie } from "./app-frame";
import { createVerifiedUserInLocalD1, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";

const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
const timeout = scaleE2ETimeout(8_000);
const alternateLocale = ENABLED_LOCALES.find((locale) => locale !== DEFAULT_LOCALE);
const email = `console-admin-${Date.now()}@example.com`;
let browser: Browser;
let context: BrowserContext | undefined;
let sessionCookie: string;
let pageErrors: string[] = [];

beforeAll(async () => {
  await createVerifiedUserInLocalD1({ email, role: "admin", idPrefix: "usr_console_admin" });
  await signInWithPassword({ email, password: SEEDED_USER_PASSWORD, redirectPath: "/admin" });
  const cookie = await getAppCookie(SESSION_COOKIE_NAME);
  if (!cookie) {
    throw new Error("Expected an authenticated administration session.");
  }
  sessionCookie = cookie;
  browser = await chromium.launch({ headless: true });
});

afterEach(async ({ task }) => {
  try {
    if (task.result?.state === "fail") {
      const page = context?.pages()[0];
      if (page) {
        await mkdir("tmp/e2e", { recursive: true });
        const artifact = `tmp/e2e/admin-console-${task.name.replace(/[^a-zA-Z0-9-]/g, "-")}-failed`;
        await Promise.allSettled([
          page.screenshot({ path: `${artifact}.png`, fullPage: true }),
          page.locator("body").ariaSnapshot().then((snapshot) => writeFile(`${artifact}.aria.txt`, snapshot)),
        ]);
      }
    }
    if (pageErrors.length > 0) {
      throw new Error(`Administration page errors:\n${pageErrors.join("\n")}`);
    }
  } finally {
    await context?.close();
    context = undefined;
  }
});

afterAll(async () => {
  await browser?.close();
});

test.each(ENABLED_LOCALES)("keeps %s navigation attached to the current customer and workspace", async (locale) => {
  const messages = await loadCatalog(locale);
  const shell = messages.Client.Admin.Shell;
  const page = await openConsole({ locale, path: `/admin?${new URLSearchParams({ email })}` });
  await page.getByRole("heading", { name: messages.Client.Admin.Users.title, exact: true }).waitFor();
  const navigation = page.getByRole("navigation", { name: shell.navigation, exact: true });
  const usersLink = navigation.getByRole("link", { name: shell.users, exact: true });
  expect(await usersLink.getAttribute("aria-current")).toBe("page");
  await page.getByRole("main").getByRole("link", { name: email, exact: true }).waitFor();
  await page.screenshot({ path: `tmp/e2e/admin-console-users-${locale}.png`, fullPage: true });

  await clickHydratedLocator(page.getByRole("main").getByRole("link", { name: email, exact: true }));
  const usersPrefix = localizedPathname({ pathname: "/admin/users/", locale });
  await page.waitForURL((url) => url.pathname.startsWith(usersPrefix), { timeout });
  await expect.poll(() => usersLink.getAttribute("aria-current"), { timeout }).toBe("page");
  expect(await page.getByRole("main").count()).toBe(1);
  expect(await page.getByRole("heading", { level: 1 }).count()).toBe(1);
  await page.getByText(messages.Client.Admin.Users.suspensionTitle, { exact: true }).waitFor();
  await page.screenshot({ path: `tmp/e2e/admin-console-user-detail-${locale}.png`, fullPage: true });

  await clickHydratedLocator(navigation.getByRole("link", { name: shell.workspaces, exact: true }));
  const workspacePath = localizedPathname({ pathname: "/admin/teams", locale });
  await page.waitForURL((url) => url.pathname === workspacePath, { timeout });
  await expect.poll(() => navigation.getByRole("link", { name: shell.workspaces, exact: true }).getAttribute("aria-current"), { timeout }).toBe("page");
}, scaleE2ETimeout(45_000));

test("opens mobile navigation, restores focus on Escape and closes it after navigation", async () => {
  const messages = await loadCatalog(DEFAULT_LOCALE);
  const shell = messages.Client.Admin.Shell;
  const page = await openConsole({ locale: DEFAULT_LOCALE, path: "/admin", mobile: true });
  const openMenu = page.getByRole("banner").getByRole("button", { name: shell.openMenu, exact: true });
  await clickHydratedLocator(openMenu);
  const drawer = page.getByRole("dialog", { name: shell.navigation, exact: true });
  await drawer.waitFor({ state: "visible", timeout });
  await page.keyboard.press("Escape");
  await drawer.waitFor({ state: "hidden", timeout });
  await expect.poll(() => openMenu.evaluate((element) => element === document.activeElement), { timeout }).toBe(true);

  await clickHydratedLocator(openMenu);
  await clickHydratedLocator(drawer.getByRole("link", { name: shell.workspaces, exact: true }));
  const workspacePath = localizedPathname({ pathname: "/admin/teams", locale: DEFAULT_LOCALE });
  await page.waitForURL((url) => url.pathname === workspacePath, { timeout });
  await drawer.waitFor({ state: "hidden", timeout });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.screenshot({ path: "tmp/e2e/admin-console-mobile.png", fullPage: true });
}, scaleE2ETimeout(30_000));

test.skipIf(!alternateLocale)("changes the console locale while preserving its query and fragment", async () => {
  if (!alternateLocale) {
    throw new Error("Expected an alternate enabled locale.");
  }
  const messages = await loadCatalog(DEFAULT_LOCALE);
  const account = messages.Client.Sidebar.user;
  const query = new URLSearchParams({ email });
  const page = await openConsole({ locale: DEFAULT_LOCALE, path: `/admin?${query}#customer-results` });
  await clickHydratedLocator(page.getByRole("button", { name: account.account }));
  await clickHydratedLocator(page.getByRole("menuitem", { name: account.changeLanguage, exact: true }));
  await clickHydratedLocator(page.getByRole("menuitem", { name: LOCALE_LABELS[alternateLocale], exact: true }));
  const localized = localizedPathname({ pathname: "/admin", locale: alternateLocale });
  await page.waitForURL((url) => url.pathname === localized, { timeout });
  const current = new URL(page.url());
  expect(current.searchParams.get("email")).toBe(email);
  expect(current.hash).toBe("#customer-results");
  const nextMessages = await loadCatalog(alternateLocale);
  await page.getByRole("heading", { name: nextMessages.Client.Admin.Users.title, exact: true }).waitFor();
}, scaleE2ETimeout(30_000));

test("signs in from Docs, enters Admin and revokes a revealed internal key", async () => {
  // The locale switch above persists a preference on the shared console account.
  const docsAdminEmail = `console-docs-admin-${Date.now()}@example.com`;
  await createVerifiedUserInLocalD1({ email: docsAdminEmail, role: "admin", idPrefix: "usr_console_docs_admin", preferredLocale: null });
  const messages = await loadCatalog(DEFAULT_LOCALE);
  const copy = messages.Client.Admin.Operations.Api;
  const locale = DEFAULT_LOCALE;
  const page = await openConsole({ locale, path: "/docs", authenticated: false });
  const authGuide = page.locator("aside:visible").getByRole("link", { name: messages.Client.Docs.Navigation.authGuide, exact: true });
  await clickHydratedLocator(authGuide);
  await page.waitForURL((url) => url.pathname === localizedPathname({ pathname: API_AUTH_DOCS_PATH, locale }));
  await page.getByRole("heading", { level: 1, name: messages.Client.Docs.Auth.title, exact: true }).waitFor();

  await clickHydratedLocator(page.getByRole("main").getByRole("link", { name: messages.Client.Docs.Auth.apiReferenceLink, exact: true }));
  await page.waitForURL((url) => url.pathname === localizedPathname({ pathname: API_DOCS_PATH, locale }));
  await page.getByRole("heading", { level: 1, name: messages.Client.Docs.ApiReference.title, exact: true }).waitFor();
  await clickHydratedLocator(page.getByPlaceholder(messages.Client.Docs.ApiReference.searchPlaceholder));
  const signInPath = localizedPathname({ pathname: "/sign-in", locale });
  await clickHydratedLocator(page.getByRole("link", { name: messages.Client.Nav.signIn, exact: true }).and(page.locator(`a[href="${signInPath}"]`)));
  await page.waitForURL((url) => url.pathname === signInPath);
  await page.getByPlaceholder(messages.Client.Auth.Common.emailPlaceholder, { exact: true }).fill(docsAdminEmail);
  await page.getByPlaceholder(messages.Client.Auth.Common.passwordPlaceholder, { exact: true }).fill(SEEDED_USER_PASSWORD);
  const signInEndpoint = new URL(`${BROWSER_RPC_BASE_PATH}/signIn`, baseUrl).href;
  const [signedIn] = await Promise.all([
    page.waitForResponse((response) => response.url() === signInEndpoint && response.request().method() === "POST"),
    clickHydratedLocator(page.getByRole("button", { name: messages.Client.Auth.SignIn.signInWithPassword, exact: true })),
  ]);
  expect(signedIn.status()).toBe(200);
  expect(await signedIn.finished()).toBeNull();
  await page.waitForURL((url) => url.pathname === localizedPathname({ pathname: REDIRECT_AFTER_SIGN_IN, locale }));

  await clickHydratedLocator(page.getByRole("link", { name: messages.Client.Sidebar.nav.adminPanel, exact: true }));
  await page.waitForURL((url) => url.pathname === localizedPathname({ pathname: "/admin", locale }));
  await page.getByRole("heading", { name: messages.Client.Admin.Users.title, exact: true }).waitFor();
  const shell = messages.Client.Admin.Shell;
  const nav = page.getByRole("navigation", { name: shell.navigation, exact: true });
  await clickHydratedLocator(nav.getByRole("menuitem", { name: shell.platformAndDevelopment, exact: true, expanded: false }));
  const apiPath = localizedPathname({ pathname: "/admin/api", locale });
  await clickHydratedLocator(nav.getByRole("link", { name: shell.internalApi, exact: true }));
  await page.waitForURL((url) => url.pathname === apiPath);
  const name = `console-read-${Date.now()}`;

  await clickHydratedLocator(page.getByRole("button", { name: copy.createTrigger, exact: true }));
  const create = page.getByRole("dialog", { name: copy.createTitle, exact: true });
  await create.getByRole("textbox", { name: copy.name, exact: true }).fill(name);
  const readScope = create.getByRole("checkbox", { name: `admin:read ${copy.scopeRead}`, exact: true });
  await clickHydratedLocator(readScope);
  await expect.poll(() => readScope.isChecked(), { timeout }).toBe(true);
  await clickHydratedLocator(create.getByRole("button", { name: copy.createKey, exact: true }));

  const reveal = page.getByRole("dialog", { name: copy.secretTitle, exact: true });
  const secret = (await reveal.getByLabel(copy.secretTitle, { exact: true }).innerText()).trim();
  expect(secret.length > 0).toBe(true);
  const endpoint = new URL(`${ADMIN_API_BASE_PATH}/users`, baseUrl);
  const authorized = await fetch(endpoint, { headers: { Authorization: `Bearer ${secret}` } });
  expect(authorized.status).toBe(200);
  await authorized.arrayBuffer();

  await clickHydratedLocator(reveal.getByRole("button", { name: copy.done, exact: true }));
  await reveal.waitFor({ state: "hidden", timeout });
  await page.reload();
  const row = page.getByRole("row", { name: new RegExp(`^${name} `) });
  await row.waitFor({ state: "visible", timeout });
  expect((await page.locator("body").innerText()).includes(secret)).toBe(false);
  await clickHydratedLocator(page.getByRole("button", { name: copy.createTrigger, exact: true }));
  await create.waitFor({ state: "visible", timeout });
  expect(await create.getByRole("textbox", { name: copy.name, exact: true }).inputValue()).toBe("");
  await clickHydratedLocator(create.getByRole("button", { name: copy.cancel, exact: true }));

  await clickHydratedLocator(row.getByRole("button", { name: copy.revoke, exact: true }));
  const revoke = page.getByRole("dialog", { name: copy.revokeTitle, exact: true });
  await clickHydratedLocator(revoke.getByRole("button", { name: copy.cancel, exact: true }));
  await row.waitFor({ state: "visible", timeout });
  const afterCancel = await fetch(endpoint, { headers: { Authorization: `Bearer ${secret}` } });
  expect(afterCancel.status).toBe(200);
  await afterCancel.arrayBuffer();
  await clickHydratedLocator(row.getByRole("button", { name: copy.revoke, exact: true }));
  await clickHydratedLocator(revoke.getByRole("button", { name: copy.revoke, exact: true }));
  await revoke.waitFor({ state: "hidden", timeout });
  await row.waitFor({ state: "hidden", timeout });
  const revoked = await fetch(endpoint, { headers: { Authorization: `Bearer ${secret}` } });
  expect(revoked.status).toBe(401);
  await revoked.arrayBuffer();
}, scaleE2ETimeout(60_000));

async function openConsole({ locale, path, mobile = false, authenticated = true }: { locale: Locale; path: string; mobile?: boolean; authenticated?: boolean }): Promise<Page> {
  pageErrors = [];
  context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 } });
  if (authenticated) {
    await context.addCookies([{ name: SESSION_COOKIE_NAME, value: sessionCookie, url: baseUrl }]);
  }
  await context.addInitScript(() => localStorage.setItem("theme", "light"));
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      pageErrors.push(message.text());
    }
  });
  page.on("crash", () => pageErrors.push("Browser page crashed"));
  page.setDefaultTimeout(timeout);
  await page.goto(new URL(localizedPathname({ pathname: path, locale }), baseUrl).href);
  return page;
}
