import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "playwright";

import { SESSION_COOKIE_NAME } from "@xsaas/app/config/constants.ts";
import { ENABLED_LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { PASSWORD_MIN_LENGTH } from "@xsaas/saas-server/modules/identity/schemas/authentication/password.schema.ts";
import { assertAccessibility } from "../../../../tools/accessibility/axe.ts";
import { clickHydratedLocator, fillHydratedField, getAppCookie } from "./app-frame";
import { createVerifiedUserInLocalD1, SEEDED_USER_PASSWORD, signInWithPassword, tooShort } from "./auth-helpers";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";

const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
const timeout = scaleE2ETimeout(8_000);
const cases = ENABLED_LOCALES.flatMap((locale) => [390, 1440].map((width) => ({ locale, width })));
const memberName = { firstName: "Accessibility", lastName: "Member" };
const memberDisplayName = `${memberName.firstName} ${memberName.lastName}`;
const memberEmail = `a11y-member-${Date.now()}@example.com`;
const adminEmail = `a11y-admin-${Date.now()}@example.com`;
let browser: Browser;
let context: BrowserContext | undefined;
let memberCookie: string;
let adminCookie: string;
let pageErrors: string[] = [];
const inspectedIncompleteTargets = new Set<string>();

beforeAll(async () => {
  await createVerifiedUserInLocalD1({ email: memberEmail, ...memberName, idPrefix: "usr_a11y_member" });
  await createVerifiedUserInLocalD1({ email: adminEmail, role: "admin", idPrefix: "usr_a11y_admin" });
  memberCookie = await signInForCookie({ email: memberEmail });
  adminCookie = await signInForCookie({ email: adminEmail });
  browser = await chromium.launch({ headless: true });
});

afterEach(async () => {
  try {
    if (pageErrors.length > 0) {
      throw new Error(`Accessibility page errors:\n${pageErrors.join("\n")}`);
    }
  } finally {
    await context?.close();
    context = undefined;
    pageErrors = [];
    inspectedIncompleteTargets.clear();
  }
});

afterAll(async () => {
  await context?.close();
  await browser?.close();
});

test.each(cases)("public accessibility in $locale at $width pixels", async ({ locale, width }) => {
  const messages = await loadCatalog(locale);
  const page = await openPage({ locale, width, path: "/" });
  await page.getByRole("heading", { name: messages.Landing.Features.heading, exact: true }).waitFor();
  await checkState({ page, label: `landing ${locale}/${width}` });

  const question = page.getByRole("button", { name: messages.Landing.Faq.emailTemplates.question, exact: true });
  await clickHydratedLocator(question);
  await expect.poll(() => question.getAttribute("aria-expanded"), { timeout }).toBe("true");
  await page.keyboard.press("Space");
  await expect.poll(() => question.getAttribute("aria-expanded"), { timeout }).toBe("false");
  await page.keyboard.press("Enter");
  await expect.poll(() => question.getAttribute("aria-expanded"), { timeout }).toBe("true");
  await page.getByText(messages.Landing.Faq.emailTemplates.answer, { exact: true }).waitFor();
  await expectFocused(question);
  await checkState({ page, label: `landing expanded FAQ ${locale}/${width}` });
}, scaleE2ETimeout(60_000));

test.each(cases)("sign-in accessibility in $locale at $width pixels", async ({ locale, width }) => {
  const messages = await loadCatalog(locale);
  const copy = messages.Client.Auth;
  const page = await openPage({ locale, width, path: "/sign-in" });
  await page.getByRole("heading", { name: copy.SignIn.heading, exact: true }).waitFor();
  const email = page.getByRole("textbox", { name: copy.Common.emailLabel, exact: true });
  const password = page.getByLabel(copy.Common.passwordPlaceholder, { exact: true });
  await fillHydratedField({ field: email, value: memberEmail });
  await checkState({ page, label: `sign-in ${locale}/${width}` });

  await email.focus();
  await page.keyboard.press("Tab");
  await expectFocused(password);
  await password.fill(tooShort(PASSWORD_MIN_LENGTH));
  await page.keyboard.press("Enter");
  await expect.poll(() => password.getAttribute("aria-invalid"), { timeout }).toBe("true");
  const describedBy = await password.getAttribute("aria-describedby");
  expect(describedBy).toBeTruthy();
  const errorText = await password.evaluate((field) =>
    (field.getAttribute("aria-describedby") ?? "").split(/\s+/)
      .filter((id) => id.endsWith("-form-item-message"))
      .map((id) => document.getElementById(id)?.textContent ?? "").join(" ").trim());
  expect(errorText.length).toBeGreaterThan(0);
  await expectFocused(password);
  await checkState({ page, label: `sign-in validation ${locale}/${width}` });
}, scaleE2ETimeout(60_000));

test.each(cases)("dashboard accessibility in $locale at $width pixels", async ({ locale, width }) => {
  const messages = await loadCatalog(locale);
  const page = await openPage({ locale, width, path: "/dashboard", cookie: memberCookie });
  await page.getByRole("heading", { level: 1, name: messages.Client.Dashboard.Workspace.personalName, exact: true }).waitFor();
  if (width === 390) {
    // SSR starts in desktop mode; wait for the media-query commit before toggling mobile navigation.
    await page.locator('[data-sidebar="sidebar"]:not([data-mobile])').waitFor({ state: "detached" });
  }
  await checkState({ page, label: `dashboard ${locale}/${width}` });

  if (width === 390) {
    const toggle = page.getByRole("button", { name: messages.Client.Sidebar.toggle, exact: true });
    await clickHydratedLocator(toggle);
    await page.getByRole("dialog").waitFor();
    await checkState({ page, label: `dashboard mobile navigation ${locale}/${width}` });
  }
  const account = page.getByRole("button").filter({ hasText: memberDisplayName });
  await clickHydratedLocator(account);
  const menu = page.getByRole("menu");
  await menu.getByRole("menuitem", { name: messages.Client.Sidebar.user.account, exact: true }).waitFor();
  await checkState({ page, label: `dashboard account menu ${locale}/${width}` });
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "hidden" });
  await expectFocused(account);
  await page.keyboard.press("Enter");
  await menu.waitFor();
  await page.keyboard.press("Escape");
  await expectFocused(account);
}, scaleE2ETimeout(60_000));

test.each(cases)("administration accessibility in $locale at $width pixels", async ({ locale, width }) => {
  const messages = await loadCatalog(locale);
  const page = await openPage({ locale, width, path: `/admin?${new URLSearchParams({ email: adminEmail })}`, cookie: adminCookie });
  await page.getByRole("heading", { name: messages.Client.Admin.Users.title, exact: true }).waitFor();
  await page.getByRole("main").getByRole("link", { name: adminEmail, exact: true }).waitFor();
  await checkState({ page, label: `admin users ${locale}/${width}` });

  if (width === 390) {
    const toggle = page.getByRole("banner").getByRole("button", { name: messages.Client.Admin.Shell.openMenu, exact: true });
    await clickHydratedLocator(toggle);
    const drawer = page.getByRole("dialog", { name: messages.Client.Admin.Shell.navigation, exact: true });
    await drawer.waitFor();
    await checkState({ page, label: `admin navigation ${locale}/${width}` });
    await page.keyboard.press("Escape");
    await drawer.waitFor({ state: "hidden" });
    await expectFocused(toggle);
  }

  await page.goto(new URL(localizedPathname({ pathname: "/admin/api", locale }), baseUrl).href);
  const copy = messages.Client.Admin.Operations.Api;
  const create = page.getByRole("button", { name: copy.createTrigger, exact: true });
  await create.waitFor();
  if (await create.isDisabled()) {
    const keys = messages.Client.Admin.CustomerApiKeys;
    await page.getByRole("alert").filter({ hasText: keys.disabled })
      .or(page.getByRole("alert").filter({ hasText: keys.featureUnavailable })).waitFor();
    await checkState({ page, label: `admin key creation unavailable ${locale}/${width}` });
    return;
  }
  await clickHydratedLocator(create);
  const dialog = page.getByRole("dialog", { name: copy.createTitle, exact: true });
  await dialog.getByRole("textbox", { name: copy.name, exact: true }).waitFor();
  await expect.poll(() => dialog.evaluate((element) => element.contains(document.activeElement)), { timeout }).toBe(true);
  await page.keyboard.press("Tab");
  await expect.poll(() => dialog.evaluate((element) => element.contains(document.activeElement)), { timeout }).toBe(true);
  await checkState({ page, label: `admin create key dialog ${locale}/${width}` });
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await expectFocused(create);
}, scaleE2ETimeout(60_000));

async function signInForCookie({ email }: { email: string }): Promise<string> {
  await signInWithPassword({ email, password: SEEDED_USER_PASSWORD });
  const cookie = await getAppCookie(SESSION_COOKIE_NAME);
  if (!cookie) {
    throw new Error("Expected a real session cookie for accessibility checks.");
  }
  return cookie;
}

async function openPage({ locale, width, path, cookie }: { locale: Locale; width: number; path: string; cookie?: string }): Promise<Page> {
  context = await browser.newContext({ viewport: { width, height: 1000 } });
  if (cookie) {
    await context.addCookies([{ name: SESSION_COOKIE_NAME, value: cookie, url: baseUrl }]);
  }
  await context.addInitScript(() => localStorage.setItem("theme", "light"));
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.setDefaultTimeout(timeout);
  await page.goto(new URL(localizedPathname({ pathname: path, locale }), baseUrl).href);
  return page;
}

async function checkState({ page, label }: { page: Page; label: string }): Promise<void> {
  await page.evaluate(async () => { await document.fonts.ready; });
  const scan = await assertAccessibility({ page, label });
  const targets = scan.incomplete.flatMap((rule) => rule.nodes)
    .flatMap((node) => Array.isArray(node.target) ? node.target : [])
    .filter((target): target is string => typeof target === "string")
    .filter((target) => !inspectedIncompleteTargets.has(target));
  if (targets.length > 0) {
    targets.forEach((target) => inspectedIncompleteTargets.add(target));
    const observations = await page.evaluate((selectors) => selectors.map((selector) => {
      const element = document.querySelector(selector);
      if (!element) {
        return { selector, found: false };
      }
      const bounds = element.getBoundingClientRect();
      const ancestors = [];
      for (let current: HTMLElement | null = element as HTMLElement; current && ancestors.length < 5; current = current.parentElement) {
        const style = getComputedStyle(current);
        ancestors.push({ tag: current.tagName.toLowerCase(), background: style.backgroundColor, image: style.backgroundImage });
      }
      const style = getComputedStyle(element);
      return {
        selector,
        found: true,
        tag: element.tagName.toLowerCase(),
        role: element.getAttribute("role"),
        attributes: Object.fromEntries(element.getAttributeNames()
          .filter((name) => name.startsWith("aria-") || name === "tabindex")
          .map((name) => [name, element.getAttribute(name)])),
        references: ["aria-describedby", "aria-labelledby", "aria-controls", "aria-owns", "aria-activedescendant"]
          .flatMap((name) => (element.getAttribute(name) ?? "").split(/\s+/).filter(Boolean)
            .map((id) => ({ attribute: name, id, found: Boolean(document.getElementById(id)) }))),
        foreground: style.color,
        background: style.backgroundColor,
        image: style.backgroundImage,
        bounds: { x: Math.round(bounds.x), y: Math.round(bounds.y), width: Math.round(bounds.width), height: Math.round(bounds.height) },
        ancestors,
      };
    }), targets);
    process.stdout.write(`[a11y] ${label}: incomplete DOM/computed evidence ${JSON.stringify(observations)}\n`);
  }
  const dimensions = await page.evaluate(() => ({ width: window.innerWidth, content: document.documentElement.scrollWidth }));
  expect(dimensions.content, `${label}: document overflow`).toBeLessThanOrEqual(dimensions.width + 1);
}

async function expectFocused(target: Locator): Promise<void> {
  await expect.poll(() => target.evaluate((element) => element === document.activeElement), { timeout }).toBe(true);
}
