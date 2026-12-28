/** @aiPurpose Exercise real switch writes, inheritance, audit history, stale editors and live admin refusal. */
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { StandardRPCJsonSerializer, StandardRPCSerializer } from "@orpc/client/standard";
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "playwright";

import { FEATURE_OVERRIDE_HISTORY_LIMIT } from "../../config/features/contracts";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { browserRpcSerialization } from "@xsaas/saas-server/contracts/browser-rpc-serialization.ts";
import { administrationContract } from "@xsaas/saas-server/contracts/browser/administration.ts";
import { featureOverrideSchema } from "@xsaas/saas-server/contracts/schemas/feature-override.schema.ts";
import { DEFAULT_MESSAGES, createVerifiedUserInLocalD1, SEEDED_USER_PASSWORD } from "./auth-helpers";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";

const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
const timeout = scaleE2ETimeout(8_000);
const copy = DEFAULT_MESSAGES.Client.Admin.Config;
const auth = DEFAULT_MESSAGES.Client.Auth;
const switchTitle = copy.switches.features.googleLogin.title;
const choices = ["inherit", "on", "off"] as const;
const codec = new StandardRPCSerializer(new StandardRPCJsonSerializer(browserRpcSerialization));
let browser: Browser;
let context: BrowserContext | undefined;
let adminEmail: string;

beforeAll(async () => {
  adminEmail = `config-admin-${crypto.randomUUID()}@example.com`;
  await createVerifiedUserInLocalD1({ email: adminEmail, role: "admin", idPrefix: "usr_config_admin" });
  browser = await chromium.launch({ headless: true });
});
afterEach(async () => {
  await context?.close();
  context = undefined;
});
afterAll(async () => {
  await browser?.close();
});

test("persists all three choices, rejects a stale editor and returns to inherited deployment state", async () => {
  const page = await signedInPage(adminEmail);
  const first = card(page);
  let original: Choice = "inherit";
  for (const choice of choices) {
    if (await first.getByRole("radio", { name: copy.switches[choice], exact: true }).isChecked()) {
      original = choice;
    }
  }
  const secondPage = await context!.newPage();
  await secondPage.goto(`${baseUrl}/admin/config`);
  const second = card(secondPage);
  const run = crypto.randomUUID();
  const offReason = `Disable during incident ${run}`;
  const staleReason = `Stale editor must not write ${run}`;
  const onReason = `Explicit enable ${run}`;
  const inheritReason = `Restore deployment inheritance ${run}`;

  try {
    const before = await queryLocalD1({ sql: "select coalesce(max(revision),0) from feature_override where key='googleLogin'" });
    await hydrated(second.getByRole("radio", { name: copy.switches[original], exact: true }));
    await expect.poll(() => second.getByRole("radio", { name: copy.switches[original], exact: true }).isChecked(), { timeout }).toBe(true);
    await expectFeatureRevision({ target: first, revision: before });
    await expectFeatureRevision({ target: second, revision: before });
    await choose({ target: first, choice: "off", reason: " \n " });
    await first.getByRole("button", { name: copy.switches.save, exact: true }).click();
    await expect.poll(() => first.getByLabel(copy.switches.reason, { exact: true }).getAttribute("aria-invalid"), { timeout }).toBe("true");
    expect(await queryLocalD1({ sql: "select coalesce(max(revision),0) from feature_override where key='googleLogin'" })).toBe(before);
    await save({ target: first, choice: "off", reason: offReason });
    await expect.poll(() => overrideValue(), { timeout }).toBe("0");
    await page.getByRole("table", { name: copy.switches.historyTitle, exact: true }).getByText(offReason, { exact: true }).waitFor({ state: "visible", timeout });

    await choose({ target: second, choice: "on", reason: staleReason });
    const operationId = administrationContract.updateFeatureOverride["~orpc"].route.operationId;
    if (!operationId) {
      throw new Error("Expected the canonical feature override operation identity");
    }
    const updateUrl = new URL(`${BROWSER_RPC_BASE_PATH}/${operationId}`, baseUrl).href;
    const staleRequest = secondPage.waitForRequest((request) => request.method() === "POST" && request.url() === updateUrl
      && request.resourceType() === "fetch" && request.frame() === secondPage.mainFrame(), { timeout });
    await second.getByRole("button", { name: copy.switches.save, exact: true }).click();
    expect(featureOverrideSchema.parse(codec.deserialize((await staleRequest).postDataJSON()))).toEqual({
      key: "googleLogin", expectedRevision: Number(before), value: true, reason: staleReason,
    });
    await second.getByRole("status").getByText(copy.switches.conflict, { exact: true }).waitFor({ state: "visible", timeout });
    expect(await second.getByLabel(copy.switches.reason, { exact: true }).inputValue()).toBe(staleReason);
    expect(await queryLocalD1({ sql: `select count(*) from feature_override_change where reason=${sqlStringLiteral(staleReason)}` })).toBe("0");

    await second.getByRole("button", { name: copy.switches.refresh, exact: true }).click();
    await expect.poll(() => second.getByLabel(copy.switches.reason, { exact: true }).inputValue(), { timeout }).toBe("");
    await save({ target: second, choice: "on", reason: onReason });
    await expect.poll(() => overrideValue(), { timeout }).toBe("1");
    await save({ target: second, choice: "inherit", reason: inheritReason });
    await expect.poll(() => overrideValue(), { timeout }).toBe("inherit");
    await second.getByText(copy.switches.deploymentSource, { exact: true }).waitFor({ state: "visible", timeout });
    await secondPage.reload();
    await expect.poll(() => second.getByRole("radio", { name: copy.switches.inherit, exact: true }).isChecked(), { timeout }).toBe(true);
    const history = secondPage.getByRole("table", { name: copy.switches.historyTitle, exact: true });
    await history.getByText(inheritReason, { exact: true }).waitFor({ state: "visible", timeout });
    const reasonRows = history.getByRole("row").filter({ has: secondPage.getByRole("cell").filter({ hasText: inheritReason }) });
    expect(await reasonRows.count()).toBe(1);
    expect(await history.getByRole("row").filter({ has: secondPage.getByRole("cell") }).count()).toBeLessThanOrEqual(FEATURE_OVERRIDE_HISTORY_LIMIT);
  } finally {
    await page.goto(`${baseUrl}/admin/config`);
    await save({ target: card(page), choice: original, reason: `Restore original override ${run}` });
  }
}, scaleE2ETimeout(60_000));

test("a loaded editor cannot mutate after the administrator is demoted to a member", async () => {
  const page = await signedInPage(adminEmail);
  const target = card(page);
  const reason = `Forbidden switch write ${crypto.randomUUID()}`;
  const before = await queryLocalD1({ sql: "select coalesce(max(revision),0) from feature_override where key='googleLogin'" });
  try {
    await queryLocalD1({ sql: `update user set role='user' where email=${sqlStringLiteral(adminEmail)}` });
    await choose({ target, choice: "off", reason });
    await target.getByRole("button", { name: copy.switches.save, exact: true }).click();
    await target.getByRole("status").getByText(DEFAULT_MESSAGES.Client.Errors.notAuthorized, { exact: true }).waitFor({ state: "visible", timeout });
    expect(await queryLocalD1({ sql: "select coalesce(max(revision),0) from feature_override where key='googleLogin'" })).toBe(before);
    expect(await queryLocalD1({ sql: `select count(*) from feature_override_change where reason=${sqlStringLiteral(reason)}` })).toBe("0");
  } finally {
    await queryLocalD1({ sql: `update user set role='admin' where email=${sqlStringLiteral(adminEmail)}` });
  }
});

async function expectFeatureRevision({ target, revision }: { target: Locator; revision: string }) {
  const row = target.getByRole("row").filter({ has: target.page().getByText(copy.switches.revision, { exact: true }) });
  await row.getByRole("cell").getByText(revision, { exact: true }).waitFor({ state: "visible", timeout });
}

function card(page: Page): Locator {
  return page.getByRole("region", { name: switchTitle, exact: true });
}

async function signedInPage(email: string): Promise<Page> {
  context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${baseUrl}/sign-in?redirect=${encodeURIComponent("/admin/config")}`);
  await fill({ field: page.getByPlaceholder(auth.Common.emailPlaceholder), value: email });
  await fill({ field: page.getByPlaceholder(auth.Common.passwordPlaceholder), value: SEEDED_USER_PASSWORD });
  await page.getByRole("button", { name: auth.SignIn.signInWithPassword, exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/admin/config", { timeout });
  await card(page).getByRole("button", { name: copy.switches.save, exact: true }).waitFor({ state: "visible", timeout });
  return page;
}

async function choose({ target, choice, reason }: { target: Locator; choice: Choice; reason: string }) {
  await hydrated(target.getByRole("radio", { name: copy.switches[choice], exact: true }));
  await target.getByRole("radio", { name: copy.switches[choice], exact: true }).check();
  await fill({ field: target.getByLabel(copy.switches.reason, { exact: true }), value: reason });
}

async function save({ target, choice, reason }: { target: Locator; choice: Choice; reason: string }) {
  await choose({ target, choice, reason });
  await target.getByRole("button", { name: copy.switches.save, exact: true }).click();
  await expect.poll(() => target.getByLabel(copy.switches.reason, { exact: true }).inputValue(), { timeout }).toBe("");
  await expect.poll(() => target.getByRole("button", { name: copy.switches.save, exact: true }).isEnabled(), { timeout }).toBe(true);
}

async function fill({ field, value }: { field: Locator; value: string }) {
  await hydrated(field);
  await field.fill(value);
  await expect.poll(() => field.inputValue(), { timeout }).toBe(value);
}

async function hydrated(field: Locator) {
  await field.waitFor({ state: "visible", timeout });
  await expect.poll(() => field.evaluate((element) => Object.keys(element).some((key) => key.startsWith("__reactProps$"))), { timeout }).toBe(true);
}

function overrideValue() {
  return queryLocalD1({ sql: "select coalesce(cast(overrideValue as text),'inherit') from feature_override where key='googleLogin'" });
}

type Choice = typeof choices[number];
