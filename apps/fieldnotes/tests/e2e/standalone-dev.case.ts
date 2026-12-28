import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { expect, inject, test } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { clientFieldnotesMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import type { StandaloneFixture } from "../../../../tests/e2e/standalone/environment.mjs";
import { fieldnotesStaff } from "../fixtures/accounts.ts";

const fixture: StandaloneFixture = inject("standalone");

test("independent Client and Admin mount Fieldnotes over its own native cookie HTTP", async () => {
  const expectedAppId = basename(resolve(dirname(fileURLToPath(import.meta.url)), "../.."));
  expect(fixture.applicationId).toBe(expectedAppId);
  const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientFieldnotesMessages });
  const browser = await chromium.launch({ headless: true });
  try {
    for (const [surface, route] of [["client", "/workspace"], ["admin", "/admin"]] as const) {
      const origin = fixture.origins[surface];
      const page = await browser.newPage({ locale: DEFAULT_LOCALE });
      await page.goto(origin + route);
      await page.waitForURL((url) => url.origin === origin && url.pathname === "/sign-in");
      await page.getByLabel(t.email(), { exact: true }).fill(fieldnotesStaff.email);
      await page.getByLabel(t.password(), { exact: true }).fill(fieldnotesStaff.password);
      const signingIn = page.waitForResponse((res) => new URL(res.url()).pathname === BROWSER_RPC_BASE_PATH + "/signIn");
      await page.getByRole("button", { name: t.signIn(), exact: true }).click();
      expect((await signingIn).status()).toBe(200);
      await page.waitForURL((url) => url.origin === origin && url.pathname === route);
      await page.getByRole("heading", { name: surface === "client" ? t.notes() : t.admin(), exact: true }).waitFor();
      expect(await page.locator('script[src="/@vite/client"]').count()).toBeGreaterThan(0);
      await page.close();
    }
  } finally {
    await browser.close();
  }
});
