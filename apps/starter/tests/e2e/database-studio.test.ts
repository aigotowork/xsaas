/** @aiPurpose Prove the packaged workbench queries real D1 through an administrator browser session. */
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { expect, test } from "vitest";
import { getTableName } from "drizzle-orm";

import { SESSION_COOKIE_NAME } from "@xsaas/app/config/constants.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { scheduledJobTable } from "@xsaas/app/db/schema.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import type { DatabaseScenarioResult } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";
import { SCHEDULED_JOB_TYPES } from "@xsaas/saas-server/modules/scheduler/jobs.ts";
import { databaseQueryRowLimit } from "@xsaas/saas-server/modules/diagnostics/schemas/query-input.ts";

import { fetchAppPath, getAppCookie } from "./app-frame";
import { SEEDED_ADMIN_EMAIL, SEEDED_MEMBER_EMAIL, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";

const databasePath = localizedPathname({ pathname: "/admin/database", locale: DEFAULT_LOCALE });
const queryPath = localizedPathname({ pathname: "/admin/database/query", locale: DEFAULT_LOCALE });
const scenariosPath = "/api/browser/database/scenarios";

test("an administrator browses real tables and executes SQL in the packaged workbench", async () => {
  await signInWithPassword({ email: SEEDED_ADMIN_EMAIL, password: SEEDED_USER_PASSWORD });
  const session = await getAppCookie(SESSION_COOKIE_NAME);
  expect(session).toBeTruthy();
  const browser = await chromium.launch({ headless: true });
  try {
    const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addCookies([{ name: SESSION_COOKIE_NAME, value: session ?? "", url: baseUrl }]);
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const messages = await loadCatalog(DEFAULT_LOCALE);
    await page.goto(new URL(`${databasePath}#view=sql`, baseUrl).href);
    await page.getByRole("heading", { name: messages.Client.Admin.Database.title, exact: true }).waitFor();
    const workbench = page.getByRole("region", { name: messages.Client.Admin.Database.title, exact: true });
    await workbench.getByRole("button", { name: "Run SQL", exact: true }).waitFor();
    await expect.poll(() => workbench.getByText("user", { exact: true }).count()).toBeGreaterThan(0);
    // CodeMirror owns the editable textbox inside its labelled editor container.
    const editor = workbench.locator('[contenteditable="true"][role="textbox"]');
    await editor.fill("SELECT 42 AS studio_probe");
    const studioHash = new URL(page.url()).hash;
    await page.getByRole("tab", { name: messages.Client.Admin.Database.dictionary, exact: true }).click();
    await page.getByRole("tab", { name: messages.Client.Admin.Database.studio, exact: true }).click();
    await expect.poll(() => editor.textContent()).toContain("SELECT 42 AS studio_probe");
    expect(new URL(page.url()).hash).toBe(studioHash);
    await workbench.getByRole("button", { name: "Run SQL", exact: true }).click();
    await expect.poll(() => workbench.getByTestId("sql-result-summary").textContent()).toContain("1 row(s)");
    await workbench.getByTestId("sql-result-grid-container").getByText("42", { exact: true }).waitFor();
    await page.screenshot({ path: "tmp/e2e/database-studio.png", fullPage: true });
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}, scaleE2ETimeout(60_000));

test.each(ENABLED_LOCALES)("an administrator inspects field meanings and runs a real diagnostic in %s", async (locale) => {
  await signInWithPassword({ email: SEEDED_ADMIN_EMAIL, password: SEEDED_USER_PASSWORD });
  const session = await getAppCookie(SESSION_COOKIE_NAME);
  expect(session).toBeTruthy();
  const messages = await loadCatalog(locale);
  const copy = messages.Client.Admin.Database;
  const scenarioCopy = messages.Client.Admin.DatabaseScenarios;
  const dictionaryCopy = messages.Client.Admin.DatabaseDictionary;
  const table = getTableName(scheduledJobTable);
  const run = crypto.randomUUID();
  const ids = [`sjob_dictionary_${run}_1`, `sjob_dictionary_${run}_2`];
  const idList = ids.map(sqlStringLiteral).join(", ");
  // Future jobs stay in D1 while the real scheduler runs in the preview.
  const runAt = Date.parse("2099-03-20T12:00:00.000Z") / 1000;
  const inspectFixture = `SELECT id, type, dedupeKey, payload, runAt, createdAt, updatedAt, updateCounter FROM ${table} WHERE id IN (${idList}) ORDER BY id`;
  const browser = await chromium.launch({ headless: true });
  try {
    for (const [index, id] of ids.entries()) {
      await queryLocalD1({ sql: `INSERT INTO ${table} (id, type, dedupeKey, payload, runAt, createdAt, updatedAt, updateCounter) VALUES (${sqlStringLiteral(id)}, ${sqlStringLiteral(SCHEDULED_JOB_TYPES.TEAM_SESSIONS_REFRESH)}, ${sqlStringLiteral(id)}, '{}', ${runAt + index}, ${runAt}, ${runAt}, 0)` });
    }
    const original = await queryLocalD1({ sql: inspectFixture });
    const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: "UTC" });
    await context.addCookies([{ name: SESSION_COOKIE_NAME, value: session ?? "", url: baseUrl }]);
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const path = localizedPathname({ pathname: "/admin/database", locale });
    const endpoint = scenariosPath;
    await page.goto(new URL(path, baseUrl).href);
    // The server-rendered Ant tabs are visible before their client event handlers attach.
    await page.waitForLoadState("networkidle");
    await page.getByRole("tab", { name: copy.dictionary, exact: true }).click();
    await expect.poll(() => new URL(page.url()).searchParams.get("inspector")).toBe("dictionary");
    const dictionary = page.getByRole("region", { name: copy.dictionary, exact: true });
    await dictionary.getByLabel(copy.search, { exact: true }).fill(table);
    await dictionary.getByRole("button").filter({ has: page.getByText(table, { exact: true }) }).click();
    await dictionary.getByText(dictionaryCopy.tables.scheduledJobTable.lifecycle, { exact: true }).waitFor();
    const fields = dictionary.getByRole("table");
    await fields.getByText("runAt", { exact: true }).first().waitFor();
    await dictionary.getByText(copy.source, { exact: true }).waitFor();
    await page.screenshot({ path: `tmp/e2e/database-dictionary-${locale}.png`, fullPage: true });
    await dictionary.getByLabel(copy.search, { exact: true }).fill(`missing-${run}`);
    await dictionary.getByText(copy.noTables, { exact: true }).waitFor();

    await page.getByRole("tab", { name: copy.scenarios, exact: true }).click();
    await expect.poll(() => new URL(page.url()).searchParams.get("inspector")).toBe("scenarios");
    const form = page.getByRole("form", { name: scenarioCopy["scheduled-jobs"].title, exact: true });
    const submit = form.getByRole("button", { name: copy.run, exact: true });

    async function saveSubmissionState(phase: string): Promise<void> {
      const formCount = await form.count();
      const state = {
        url: page.url(),
        activeTabs: await page.getByRole("tab", { selected: true }).allTextContents(),
        formCount,
        submitCount: await submit.count(),
        accessibility: formCount === 1 ? await form.ariaSnapshot({ timeout: scaleE2ETimeout(1_000) }) : null,
        forms: await form.evaluateAll((nodes) => nodes.map((node) => ({
          name: node.getAttribute("aria-label"),
          buttons: Array.from(node.querySelectorAll("button"), (button) => ({
            text: button.textContent,
            label: button.getAttribute("aria-label"),
            disabled: button.matches(":disabled"),
            outerHTML: button.outerHTML,
          })),
          fieldsets: Array.from(node.querySelectorAll("fieldset"), (fieldset) => ({ disabled: fieldset.disabled })),
          fields: Array.from(node.querySelectorAll("input"), (input) => ({ name: input.id, value: input.value, disabled: input.matches(":disabled") })),
        }))),
      };
      await mkdir("tmp/e2e", { recursive: true });
      await writeFile(`tmp/e2e/database-submit-${locale}-${phase}.json`, JSON.stringify(state, null, 2));
    }

    async function submitScenario(phase: string) {
      await saveSubmissionState(phase);
      try {
        await expect.poll(() => submit.evaluateAll((buttons) => buttons.length === 1 && !buttons[0].matches(":disabled")),
          { timeout: scaleE2ETimeout(10_000) }).toBe(true);
        const [response] = await Promise.all([
          page.waitForResponse((response) => new URL(response.url()).pathname === endpoint && response.request().method() === "POST"),
          submit.click(),
        ]);
        return response;
      } catch (cause) {
        await saveSubmissionState(`${phase}-failed`);
        throw cause;
      }
    }

    await form.getByLabel(scenarioCopy.parameters.from.label).fill("2099-03-20T12:00");
    await form.getByLabel(scenarioCopy.parameters.until.label).fill("2099-03-20T12:01");
    await form.getByLabel(scenarioCopy.parameters.limit.label).fill("1");
    const response = await submitScenario("initial");
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(response.request().postDataJSON()).toMatchObject({
      id: "scheduled-jobs",
      locale,
      parameters: { from: "2099-03-20T12:00:00.000Z", until: "2099-03-20T12:01:00.000Z", limit: "1" },
    });
    const result = await response.json() as DatabaseScenarioResult;
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].id).toBe(ids[0]);
    expect(result.truncated).toBe(true);
    expect(result.queries?.length).toBeGreaterThan(0);
    const results = page.getByRole("region", { name: copy.results, exact: true });
    // This fixture uses the same value for id and dedupeKey, so verify the ID column.
    await expect.poll(() => results.getByRole("table", { name: copy.resultTable, exact: true })
      .getByRole("row").nth(1).getByRole("cell").first().textContent()).toBe(ids[0]);
    await results.getByText(copy.truncated, { exact: true }).waitFor();
    await results.getByText(copy.executedSql, { exact: true }).click();
    await expect.poll(() => results.textContent()).toContain(result.queries?.[0].sql);
    expect(await queryLocalD1({ sql: inspectFixture })).toBe(original);
    await page.screenshot({ path: `tmp/e2e/database-scenarios-${locale}.png`, fullPage: true });

    await form.getByLabel(scenarioCopy.parameters.from.label).fill("2099-03-20T12:02");
    await form.getByLabel(scenarioCopy.parameters.until.label).fill("2099-03-20T12:03");
    const emptyResponse = await submitScenario("empty");
    expect(emptyResponse.status()).toBe(200);
    expect(emptyResponse.request().postDataJSON()).toMatchObject({
      id: "scheduled-jobs",
      locale,
      parameters: { from: "2099-03-20T12:02:00.000Z", until: "2099-03-20T12:03:00.000Z", limit: "1" },
    });
    expect((await emptyResponse.json() as DatabaseScenarioResult).rows).toHaveLength(0);
    await results.getByText(scenarioCopy["scheduled-jobs"].emptyDescription, { exact: true }).waitFor();
    const limit = form.getByLabel(scenarioCopy.parameters.limit.label);
    const minimumLimit = String(databaseQueryRowLimit.meta()?.minimum);
    expect(await limit.getAttribute("aria-valuemin")).toBe(minimumLimit);
    await limit.fill("0");
    await limit.blur();
    await expect.poll(() => limit.inputValue()).toBe(minimumLimit);
    const normalizedResponse = await submitScenario("normalized-limit");
    expect(normalizedResponse.status()).toBe(200);
    expect(normalizedResponse.request().postDataJSON()).toMatchObject({
      id: "scheduled-jobs", locale,
      parameters: { from: "2099-03-20T12:02:00.000Z", until: "2099-03-20T12:03:00.000Z", limit: minimumLimit },
    });
    expect((await normalizedResponse.json() as DatabaseScenarioResult).rows).toHaveLength(0);
    await results.getByText(scenarioCopy["scheduled-jobs"].emptyDescription, { exact: true }).waitFor();

    // The time fields preserve an invalid range so the real service's refusal reaches the form.
    await form.getByLabel(scenarioCopy.parameters.until.label).fill("2099-03-20T12:02");
    const invalidResponse = await submitScenario("invalid-range");
    expect(invalidResponse.status()).toBe(400);
    expect(invalidResponse.request().postDataJSON()).toMatchObject({
      id: "scheduled-jobs", locale,
      parameters: { from: "2099-03-20T12:02:00.000Z", until: "2099-03-20T12:02:00.000Z", limit: minimumLimit },
    });
    await form.getByRole("alert").getByText(copy.queryError, { exact: true }).waitFor();
    expect(await queryLocalD1({ sql: inspectFixture })).toBe(original);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
    await queryLocalD1({ sql: `DELETE FROM ${table} WHERE id IN (${idList})` });
  }
}, scaleE2ETimeout(90_000));

test.each([queryPath, scenariosPath])("anonymous and member requests cannot query D1 at %s", async (path) => {
  const body = JSON.stringify(path === queryPath
    ? { procedure: "query", query: { sql: "SELECT 1", parameters: [] } }
    : { id: "scheduled-jobs", parameters: {}, locale: DEFAULT_LOCALE });
  const headers = { "content-type": "application/json", origin: new URL(getE2ERuntimeEnv().E2E_BASE_URL).origin };
  expect((await fetchAppPath(path, { method: "POST", headers, body })).status).toBe(401);

  await signInWithPassword({ email: SEEDED_MEMBER_EMAIL, password: SEEDED_USER_PASSWORD });
  const session = await getAppCookie(SESSION_COOKIE_NAME);
  const response = await fetchAppPath(path, {
    method: "POST",
    headers: { ...headers, Cookie: `${SESSION_COOKIE_NAME}=${session}` },
    body,
  });
  expect(response.status).toBe(403);
  expect(response.headers.get("cache-control")).toContain("no-store");
});
