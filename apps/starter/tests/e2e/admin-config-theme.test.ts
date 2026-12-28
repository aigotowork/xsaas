/** @aiPurpose Keep Ant Design themes correct after hydration and full-page reloads. */
import { expect, test } from "vitest";
import { chromium } from "playwright";

import { DEFAULT_MESSAGES, SEEDED_ADMIN_EMAIL, SEEDED_USER_PASSWORD } from "./auth-helpers";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";

const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
const timeout = scaleE2ETimeout(8_000);

test("applies the stored dark theme after a hard reload without retaining server light styles", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext();
    await context.addInitScript(() => {
      if (!localStorage.getItem("theme")) {
        localStorage.setItem("theme", "light");
      }
    });
    const page = await context.newPage();
    const auth = DEFAULT_MESSAGES.Client.Auth;
    await page.goto(`${baseUrl}/sign-in?redirect=%2Fadmin%2Fconfig`);
    await expect.poll(() => page.getByPlaceholder(auth.Common.emailPlaceholder).evaluate((element) =>
      Object.keys(element).some((key) => key.startsWith("__reactProps$"))), { timeout }).toBe(true);
    await page.getByPlaceholder(auth.Common.emailPlaceholder).fill(SEEDED_ADMIN_EMAIL);
    await page.getByPlaceholder(auth.Common.passwordPlaceholder).fill(SEEDED_USER_PASSWORD);
    await page.getByRole("button", { name: auth.SignIn.signInWithPassword, exact: true }).click();
    await page.waitForURL((url) => url.pathname.endsWith("/admin/config"), { timeout });
    const card = page.getByRole("region", { name: DEFAULT_MESSAGES.Client.Admin.Config.switches.features.googleLogin.title, exact: true });
    await expect.poll(() => page.locator("html").getAttribute("class"), { timeout }).toContain("light");
    const lightBackground = await card.evaluate((element) => getComputedStyle(element).backgroundColor);

    await page.evaluate(() => localStorage.setItem("theme", "dark"));
    await page.reload();
    await expect.poll(() => page.locator("html").getAttribute("class"), { timeout }).toContain("dark");
    await expect.poll(() => card.evaluate((element) => getComputedStyle(element).backgroundColor), { timeout }).not.toBe(lightBackground);
    const darkBackground = await card.evaluate((element) => getComputedStyle(element).backgroundColor);

    await page.reload();
    await expect.poll(() => card.evaluate((element) => getComputedStyle(element).backgroundColor), { timeout }).toBe(darkBackground);
    await page.evaluate(() => localStorage.setItem("theme", "light"));
    await page.reload();
    await expect.poll(() => card.evaluate((element) => getComputedStyle(element).backgroundColor), { timeout }).toBe(lightBackground);
  } finally {
    await browser.close();
  }
}, scaleE2ETimeout(45_000));

