/** @aiPurpose Cover resource directory authorization, localized URL filters, safe destinations and narrow-screen details. */
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, type Page } from "playwright";
import { expect, test } from "vitest";

import { SESSION_COOKIE_NAME } from "@xsaas/app/config/constants.ts";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";

import { clickAppRole, clickHydratedLocator, expectAppLabelValue, expectAppPathname, expectAppRole, expectAppText, expectAppTextOneOf, expectNoAppText, fetchAppPath, fillAppLabel, getAppCookie, getAppCurrentUrl, navigateAppFrame } from "./app-frame";
import { SEEDED_ADMIN_EMAIL, SEEDED_MEMBER_EMAIL, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";

const timeout = scaleE2ETimeout(8_000);
const journeyTimeout = scaleE2ETimeout(60_000);

test.each(ENABLED_LOCALES)("restores localized resource filters and recovers from no results in %s", async (locale) => {
  const copy = (await loadCatalog(locale)).Client.Admin.Resources;
  const path = localizedPathname({ pathname: "/admin/resources", locale });
  await signInWithPassword({ email: SEEDED_ADMIN_EMAIL, password: SEEDED_USER_PASSWORD });
  await navigateAppFrame(`${path}?provider=unsupported&category=unsupported&q=%20%20%20`);
  await expectAppPathname(path);
  await expectAppRole("heading", copy.title, { exact: true });
  await clickAppRole("button", copy.sourceTitle, { exact: true });
  await expectAppText(copy.sourceDescription, { exact: true });
  await clickAppRole("heading", copy.title, { exact: true });
  await expectAppRole("article", copy.kinds.worker.name, { exact: true });
  await expectAppRole("article", copy.kinds.googleOAuth.name, { exact: true });

  await clickAppRole("combobox", copy.filters.provider, { exact: true });
  await clickAppRole("option", copy.providers.google, { exact: true });
  await clickAppRole("combobox", copy.filters.category, { exact: true });
  await clickAppRole("option", copy.categories.identity, { exact: true });
  await fillAppLabel({ label: copy.filters.search, value: copy.kinds.googleOAuth.name });
  await expectAppRole("article", copy.kinds.googleOAuth.name, { exact: true });
  await expectNoAppText(copy.kinds.worker.purpose, { exact: true });
  await clickAppRole("button", `${copy.technicalDetails}: ${copy.kinds.googleOAuth.name}`, { exact: true });
  await expectAppTextOneOf([copy.scopes.resource, copy.scopes.service]);
  await clickAppRole("heading", copy.title, { exact: true });
  await expect.poll(() => {
    const params = new URL(getAppCurrentUrl()).searchParams;
    return [params.get("q"), params.get("provider"), params.get("category")];
  }, { timeout }).toEqual([copy.kinds.googleOAuth.name, "google", "identity"]);

  await navigateAppFrame(getAppCurrentUrl());
  await expectAppLabelValue({ label: copy.filters.search, value: copy.kinds.googleOAuth.name });
  await expectAppRole("article", copy.kinds.googleOAuth.name, { exact: true });
  await expectNoAppText(copy.kinds.worker.purpose, { exact: true });

  await fillAppLabel({ label: copy.filters.search, value: `no-resource-${crypto.randomUUID()}` });
  await expectAppText(copy.empty, { exact: true });
  await clickAppRole("button", copy.filters.reset, { exact: true });
  await expectAppRole("article", copy.kinds.worker.name, { exact: true });
  await expectAppLabelValue({ label: copy.filters.search, value: "" });
  await expect.poll(() => {
    const params = new URL(getAppCurrentUrl()).searchParams;
    return [params.has("q"), params.has("provider"), params.has("category")];
  }, { timeout }).toEqual([false, false, false]);
}, journeyTimeout);

test.each(ENABLED_LOCALES)("keeps destinations and technical details usable on a narrow dark page in %s", async (locale) => {
  const messages = await loadCatalog(locale);
  const copy = messages.Client.Admin.Resources;
  await signInWithPassword({ email: SEEDED_ADMIN_EMAIL, password: SEEDED_USER_PASSWORD });
  const session = await getAppCookie(SESSION_COOKIE_NAME);
  if (!session) {
    throw new Error("The seeded administrator did not receive a session");
  }
  const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
  const browser = await chromium.launch({ headless: true });
  let observedPage: Page | undefined;
  let succeeded = false;
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addCookies([{ name: SESSION_COOKIE_NAME, value: session, url: baseUrl }]);
    await context.addInitScript(() => localStorage.setItem("theme", "dark"));
    const page = await context.newPage();
    observedPage = page;
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") {
        pageErrors.push(message.text());
      }
    });
    await page.goto(new URL(localizedPathname({ pathname: "/admin/resources", locale }), baseUrl).href);
    const directory = page.getByRole("region", { name: copy.directory, exact: true });
    await directory.waitFor({ state: "visible", timeout });
    await expect.poll(() => page.locator("html").getAttribute("class"), { timeout }).toContain("dark");

    const destinations = directory.getByRole("link");
    await expect.poll(() => destinations.count(), { timeout }).toBeGreaterThan(0);
    const attributes = await destinations.evaluateAll((links) => links.map((link) => ({
      href: link.getAttribute("href"), target: link.getAttribute("target"), rel: link.getAttribute("rel"),
    })));
    for (const link of attributes.filter((link) => link.target === "_blank")) {
      expect(link.href).toBeTruthy();
      expect(new URL(link.href ?? "").protocol).toBe("https:");
      expect(link.rel).toContain("noopener");
      expect(link.rel).toContain("noreferrer");
    }
    expect(attributes.some((link) => link.target === "_blank")).toBe(true);

    const firstEntry = directory.getByRole("article", { name: copy.kinds.worker.name, exact: true });
    // The filter and native disclosure share one client workspace; commit it before toggling.
    await clickHydratedLocator(page.getByRole("textbox", { name: copy.filters.search, exact: true }));
    const disclosure = firstEntry.locator("details");
    const technicalDetails = firstEntry.getByText(copy.technicalDetails, { exact: true });
    await expect.poll(() => disclosure.getAttribute("open"), { timeout }).toBe(null);
    await technicalDetails.focus();
    await expect.poll(() => technicalDetails.evaluate((node) => node === document.activeElement), { timeout }).toBe(true);
    await technicalDetails.press("Enter");
    await expect.poll(() => disclosure.getAttribute("open"), { timeout }).toBe("");
    await firstEntry.getByText(copy.configurationKeys, { exact: true }).waitFor({ state: "visible", timeout });
    await technicalDetails.press("Space");
    await expect.poll(() => disclosure.getAttribute("open"), { timeout }).toBe(null);
    await firstEntry.getByText(copy.configurationKeys, { exact: true }).waitFor({ state: "hidden", timeout });
    await technicalDetails.press("Enter");
    await expect.poll(() => disclosure.getAttribute("open"), { timeout }).toBe("");
    await firstEntry.getByText(copy.configurationKeys, { exact: true }).waitFor({ state: "visible", timeout });
    await expect.poll(() => directory.evaluate((element) => element.scrollWidth <= element.clientWidth), { timeout }).toBe(true);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), { timeout }).toBe(true);
    const configurationLink = firstEntry.getByRole("link", { name: copy.openConfiguration, exact: true });
    await configurationLink.waitFor({ state: "visible", timeout });
    const configurationPath = localizedPathname({ pathname: "/admin/config", locale });
    expect(await configurationLink.getAttribute("href")).toBe(`${configurationPath}?section=infrastructure`);
    await clickHydratedLocator(configurationLink);
    await page.waitForURL((url) => url.pathname === configurationPath, { timeout });
    const integrationsTab = page.getByRole("tab", { name: messages.Client.Admin.Config.sections.integrations, exact: true });
    await clickHydratedLocator(integrationsTab);
    await page.waitForURL((url) => url.pathname === configurationPath && url.searchParams.get("section") === "integrations", { timeout });
    await expect.poll(() => integrationsTab.getAttribute("aria-selected"), { timeout }).toBe("true");
    // The same resource appears beside both its Google and resource-location settings.
    const integrationsPanel = page.getByRole("tabpanel", { name: messages.Client.Admin.Config.sections.integrations, exact: true });
    const googleShortcut = integrationsPanel.getByRole("listitem").filter({
      has: page.getByLabel(`${copy.technicalDetails}: ${copy.kinds.googleOAuth.name}`, { exact: true }),
    }).first();
    await clickHydratedLocator(googleShortcut.getByRole("button", { name: `${copy.technicalDetails}: ${copy.kinds.googleOAuth.name}`, exact: true }));
    await page.getByRole("tooltip").getByText(copy.kinds.googleOAuth.purpose, { exact: true }).waitFor({ state: "visible", timeout });

    await page.goto(new URL(localizedPathname({ pathname: "/admin/jobs", locale }), baseUrl).href);
    await clickHydratedLocator(page.getByRole("button", { name: `${copy.technicalDetails}: ${copy.kinds.worker.name}`, exact: true }));
    await page.getByRole("tooltip").getByText(copy.kinds.worker.purpose, { exact: true }).waitFor({ state: "visible", timeout });
    expect(pageErrors).toEqual([]);
    succeeded = true;
  } finally {
    try {
      if (!succeeded && observedPage) {
        await mkdir("tmp/e2e", { recursive: true });
        const artifact = `tmp/e2e/admin-resources-${locale}-failed`;
        await Promise.allSettled([
          observedPage.screenshot({ path: `${artifact}.png`, fullPage: true }),
          observedPage.locator("body").ariaSnapshot().then((snapshot) => writeFile(`${artifact}.aria.txt`, snapshot)),
          observedPage.evaluate(() => ({
            url: location.href,
            activeElement: document.activeElement?.outerHTML,
            disclosures: Array.from(document.querySelectorAll("details"), (node) => ({ open: node.open, html: node.outerHTML })),
          })).then((state) => writeFile(`${artifact}.json`, JSON.stringify(state, null, 2))),
        ]);
      }
    } finally {
      await browser.close();
    }
  }
}, journeyTimeout);

test("refuses anonymous HTML and RSC resource requests", async () => {
  for (const rsc of [false, true]) {
    const response = await fetchAppPath("/admin/resources", {
      redirect: "manual", headers: rsc ? { RSC: "1" } : {},
    });
    expect([302, 303, 307, 308]).toContain(response.status);
    expect(response.headers.get("location")).toBeTruthy();
    expect(await response.text()).not.toContain("data-external-resource-links");
  }
});

test("refuses signed-in members before resource data is rendered", async () => {
  await signInWithPassword({ email: SEEDED_MEMBER_EMAIL, password: SEEDED_USER_PASSWORD });
  const session = await getAppCookie(SESSION_COOKIE_NAME);
  expect(session).toBeTruthy();
  for (const rsc of [false, true]) {
    const response = await fetchAppPath("/admin/resources", {
      redirect: "manual",
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${session}`, ...(rsc ? { RSC: "1" } : {}) },
    });
    expect([302, 303, 307, 308]).toContain(response.status);
    expect(response.headers.get("location")).toBeTruthy();
    expect(await response.text()).not.toContain("data-external-resource-links");
  }
});
