/** @aiPurpose Exercise localized analytics discovery, query recipes and guard ordering in the browser. */
import { expect, test } from "vitest";
import { chromium } from "playwright";
import { SESSION_COOKIE_NAME } from "@xsaas/app/config/constants.ts";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { ANALYTICS_SCENARIOS } from "@xsaas/saas-server/modules/analytics/catalog/scenarios.ts";
import { clickAppRole, clickHydratedLocator, expectAppLabelValue, expectAppPathname, expectAppRole, expectAppText, fetchAppPath, fillAppLabel, getAppCookie, getAppCurrentUrl, navigateAppFrame } from "./app-frame";
import { SEEDED_ADMIN_EMAIL, SEEDED_MEMBER_EMAIL, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";

const timeout = scaleE2ETimeout(8_000);
const journeyTimeout = scaleE2ETimeout(60_000);

test.each(ENABLED_LOCALES)("keeps analytics scenario and query state across locale %s navigation", async (locale) => {
  const copy = (await loadCatalog(locale)).Client.Admin.Analytics;
  const path = localizedPathname({ pathname: "/admin/analytics", locale });
  await signInWithPassword({ email: SEEDED_ADMIN_EMAIL, password: SEEDED_USER_PASSWORD });
  await navigateAppFrame(`${path}?scenario=checkout_funnel`);
  await expectAppPathname(path);
  await expectAppRole("heading", copy.title, { exact: true });
  await expectAppRole("heading", copy.scenarios.checkout_funnel.title, { exact: true });
  await expectAppText(copy.scenarios.checkout_funnel.denominator, { exact: true });
  await expectAppRole("link", copy.inspectEvent.replace("{event}", "purchase"), { exact: true });
  await clickAppRole("tab", copy.views.queries, { exact: true });
  await expectAppText("checkout_step_activity", { exact: true });
  await expectAppRole("button", copy.copyJson, { exact: true });
  await expect.poll(() => {
    const params = new URL(getAppCurrentUrl()).searchParams;
    return [params.get("scenario"), params.get("view")];
  }, { timeout }).toEqual(["checkout_funnel", "queries"]);
  await navigateAppFrame(getAppCurrentUrl());
  await expectAppRole("heading", copy.scenarios.checkout_funnel.title, { exact: true });
  await expectAppText("checkout_step_activity", { exact: true });

  await clickAppRole("tab", copy.views.events, { exact: true });
  await fillAppLabel({ label: copy.search, value: "purchase" });
  await expectAppText(copy.eventFacts.purchase, { exact: true });
  await expect.poll(() => new URL(getAppCurrentUrl()).searchParams.get("q"), { timeout }).toBe("purchase");
  await navigateAppFrame(getAppCurrentUrl());
  await expectAppLabelValue({ label: copy.search, value: "purchase" });
  await expectAppText(copy.eventFacts.purchase, { exact: true });
}, journeyTimeout);

test("unknown scenario has an explicit recovery path back to the native catalog", async () => {
  const locale = ENABLED_LOCALES[0];
  const copy = (await loadCatalog(locale)).Client.Admin.Analytics;
  const path = localizedPathname({ pathname: "/admin/analytics", locale });
  await signInWithPassword({ email: SEEDED_ADMIN_EMAIL, password: SEEDED_USER_PASSWORD });
  await navigateAppFrame(`${path}?scenario=nonexistent-scenario`);
  await expectAppText(copy.unknownScenario, { exact: true });
  // There is one reset in the filter bar and another beside the empty-state explanation.
  await fillAppLabel({ label: copy.search, value: "purchase" });
  await expect.poll(() => new URL(getAppCurrentUrl()).searchParams.has("scenario"), { timeout }).toBe(false);
  await clickAppRole("button", copy.reset, { exact: true });
  await expectAppLabelValue({ label: copy.search, value: "" });
  await expectAppRole("heading", copy.scenarios.acquisition.title, { exact: true });
}, journeyTimeout);

test("copies the native query and endpoint on a narrow screen without sending analytics requests", async () => {
  const locale = ENABLED_LOCALES[0];
  const copy = (await loadCatalog(locale)).Client.Admin.Analytics;
  const scenario = ANALYTICS_SCENARIOS.find((candidate) => candidate.id === "checkout_funnel");
  const recipe = scenario?.queries[0];
  expect(recipe).toBeDefined();
  if (!recipe) {
    throw new Error("The native checkout activity query is missing");
  }
  await signInWithPassword({ email: SEEDED_ADMIN_EMAIL, password: SEEDED_USER_PASSWORD });
  const session = await getAppCookie(SESSION_COOKIE_NAME);
  if (!session) {
    throw new Error("The seeded administrator did not receive a session");
  }
  const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      permissions: ["clipboard-read", "clipboard-write"],
    });
    await context.addCookies([{ name: SESSION_COOKIE_NAME, value: session, url: baseUrl }]);
    const page = await context.newPage();
    const googleRequests: string[] = [];
    await page.route(/https:\/\/[^/]*(?:google-analytics\.com|googletagmanager\.com)\//, (route) => {
      googleRequests.push(route.request().url());
      return route.abort();
    });
    const path = localizedPathname({ pathname: "/admin/analytics", locale });
    await page.goto(new URL(`${path}?view=queries&scenario=checkout_funnel`, baseUrl).href);
    await page.getByRole("heading", { name: copy.scenarios.checkout_funnel.title, exact: true }).waitFor({ state: "visible", timeout });
    await clickHydratedLocator(page.getByRole("button", { name: copy.copyJson, exact: true }));
    await expect.poll(async () => JSON.parse(await page.evaluate(() => navigator.clipboard.readText())), { timeout }).toEqual(recipe.request);
    await clickHydratedLocator(page.getByRole("button", { name: copy.copyEndpoint, exact: true }));
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText()), { timeout }).toBe(recipe.endpoint);
    const links = await page.getByRole("link").evaluateAll((elements) => elements.filter((element) => element.getAttribute("target") === "_blank")
      .map((element) => ({ href: element.getAttribute("href"), rel: element.getAttribute("rel") })));
    const analytics = links.find((link) => link.href && new URL(link.href).hostname === "analytics.google.com");
    expect(analytics).toBeDefined();
    expect(analytics?.rel).toContain("noopener");
    expect(analytics?.rel).toContain("noreferrer");
    expect(googleRequests).toEqual([]);
  } finally {
    await browser.close();
  }
}, journeyTimeout);

test("anonymous and member HTML or RSC requests cannot read analytics administration", async () => {
  for (const rsc of [false, true]) {
    const response = await fetchAppPath("/admin/analytics", {
      redirect: "manual", headers: rsc ? { RSC: "1" } : {},
    });
    expect([302, 303, 307, 308]).toContain(response.status);
    expect(response.headers.get("location")).toBeTruthy();
  }
  await signInWithPassword({ email: SEEDED_MEMBER_EMAIL, password: SEEDED_USER_PASSWORD });
  const session = await getAppCookie(SESSION_COOKIE_NAME);
  expect(session).toBeTruthy();
  for (const rsc of [false, true]) {
    const response = await fetchAppPath("/admin/analytics", {
      redirect: "manual",
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${session}`, ...(rsc ? { RSC: "1" } : {}) },
    });
    expect([302, 303, 307, 308]).toContain(response.status);
    expect(response.headers.get("location")).toBeTruthy();
  }
}, journeyTimeout);
