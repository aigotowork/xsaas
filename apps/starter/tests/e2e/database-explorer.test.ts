/** @aiPurpose Exercise the administrator database explorer with real D1 data and isolated transport failures. */
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, type Locator, type Page, type Route } from "playwright";
import { expect, test } from "vitest";

import { SESSION_COOKIE_NAME } from "@xsaas/app/config/constants.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import type { DatabaseScenarioExecution } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";
import { SCHEDULED_JOB_TYPES } from "@xsaas/saas-server/modules/scheduler/jobs.ts";
import type { DatabaseExplorerRequest } from "@xsaas/saas-server/modules/diagnostics/schemas/database-explorer.schema.ts";

import { clickHydratedLocator, fillHydratedField, getAppCookie } from "./app-frame";
import { SEEDED_ADMIN_EMAIL, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";

const databasePath = "/admin/database";
const explorePath = "/api/browser/database/explore";
const WORKSPACE_VIEWPORTS = [{ width: 1440, height: 768 }, { width: 1024, height: 768 }, { width: 390, height: 844 }];
const MIN_VISIBLE_CANVAS_HEIGHT = 320;
const WORKSPACE_EVIDENCE_DIRECTORY = "tmp/e2e/database-explorer-workspace";
const SCHEDULED_JOB_TIMEZONE_OFFSET_MINUTES = 345;
const TEAM_RESULT_KEYS = ["teamId", "teamName", "membershipId", "membershipTeamId", "membershipUserId", "membershipInvitedBy",
  "isActive", "roleId", "memberUserId", "memberEmail", "inviterUserId", "inviterEmail"] as const;

test("the first-screen canvas intersects all three workspace viewports by at least 320px", async () => {
  const session = await getAdministratorCookie();
  const browser = await chromium.launch({ headless: true });
  try {
    const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
    const context = await browser.newContext();
    await context.addInitScript(() => localStorage.setItem("theme", "light"));
    await context.addCookies([{ name: SESSION_COOKIE_NAME, value: session, url: baseUrl }]);
    const page = await context.newPage();
    const messages = await loadCatalog(DEFAULT_LOCALE);
    const copy = messages.Client.Admin.DatabaseExplorer;
    const path = localizedPathname({ pathname: databasePath, locale: DEFAULT_LOCALE });
    const failures: string[] = [];
    for (const viewport of WORKSPACE_VIEWPORTS) {
      await page.setViewportSize(viewport);
      await page.goto(new URL(path + "?inspector=explore", baseUrl).href);
      const workspace = page.getByRole("region", { name: copy.workspace, exact: true });
      await workspace.waitFor({ state: "visible" });
      try {
        await assertFirstScreenWorkspace({ page, workspace, copy });
      } catch (error) {
        failures.push(viewport.width + "x" + viewport.height + ": " + String(error));
      } finally {
        await captureWorkspaceCheckpoint({ page, name: "first-screen-" + viewport.width + "x" + viewport.height });
      }
    }
    expect(failures).toEqual([]);
  } finally {
    await browser.close();
  }
}, scaleE2ETimeout(90_000));

test("an administrator explores real team records, plan indexes, local scope, and prior-run parameters", async () => {
  const fixture = makeFixture();
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    await seedFixture({ fixture });
    const session = await getAdministratorCookie();
    browser = await chromium.launch({ headless: true });
    const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
    const context = await browser.newContext({ viewport: { width: 1440, height: 768 }, timezoneId: "UTC" });
    await context.addInitScript(() => localStorage.setItem("theme", "light"));
    await context.addCookies([{ name: SESSION_COOKIE_NAME, value: session, url: baseUrl }]);
    const page = await context.newPage();
    const errors: string[] = [];
    let explorerRequests = 0;
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === explorePath
        && request.method() === "POST") {
        explorerRequests += 1;
      }
    });
    const messages = await loadCatalog(DEFAULT_LOCALE);
    const common = messages.Client.Admin.Database;
    const scenarioCopy = messages.Client.Admin.DatabaseScenarios;
    const explorerCopy = messages.Client.Admin.DatabaseExplorer;
    const path = localizedPathname({ pathname: databasePath, locale: DEFAULT_LOCALE });
    const endpoint = explorePath;
    await page.goto(new URL(`${path}?inspector=explore`, baseUrl).href);
    await page.getByRole("tab", { name: common.explore, exact: true }).waitFor({ state: "visible" });
    await clickHydratedLocator(page.getByRole("tab", { name: common.explore, exact: true }));
    const workspace = page.getByRole("region", { name: explorerCopy.workspace, exact: true });
    await workspace.waitFor({ state: "visible" });

    const scenario = selectTrigger({ page, name: explorerCopy.scenario });
    await clickHydratedLocator(scenario);
    await clickHydratedLocator(page.locator(".ant-select-dropdown:visible").getByText(scenarioCopy["team-members"].title, { exact: true }));
    await showParameters({ workspace, copy: explorerCopy });
    await fillHydratedField({ field: page.getByLabel(scenarioCopy.parameters.teamId.label, { exact: true }), value: fixture.teamId });
    const limit = page.getByLabel(scenarioCopy.parameters.limit.label, { exact: true });
    await fillHydratedField({ field: limit, value: "3" });
    await hideParameters({ page, workspace, copy: explorerCopy });

    const firstResponsePromise = page.waitForResponse((response) => new URL(response.url()).pathname === endpoint
      && response.request().method() === "POST");
    await clickHydratedLocator(workspace.getByRole("button", { name: explorerCopy.runWithPlan, exact: true }));
    const firstResponse = await firstResponsePromise;
    expect(firstResponse.status()).toBe(200);
    expect(firstResponse.headers()["cache-control"]).toContain("no-store");
    expect(firstResponse.request().postDataJSON()).toMatchObject({
      id: "team-members",
      locale: DEFAULT_LOCALE,
      parameters: { teamId: fixture.teamId, limit: "3" },
      diagnostics: "metrics-and-plan",
    });
    const firstExecution = await firstResponse.json() as DatabaseScenarioExecution;
    const expectedMembershipIds = fixture.memberships.slice(0, 3).map((membership) => membership.id);
    expect(firstExecution.run.status).toBe("completed");
    expect(firstExecution.run.parameters).toEqual({ teamId: fixture.teamId, limit: "3" });
    expect(firstExecution.result?.rows.map((row) => row.membershipId)).toEqual(expectedMembershipIds);
    expect(firstExecution.result?.rows.map((row) => row.memberEmail)).toEqual([
      fixture.memberOneEmail, fixture.memberTwoEmail, fixture.memberThreeEmail,
    ]);
    expect(firstExecution.result?.rows[0]).toMatchObject({ inviterEmail: fixture.memberTwoEmail, isActive: true });
    expect(firstExecution.result?.rows[1]).toMatchObject({ inviterEmail: null, membershipInvitedBy: null });
    expect(firstExecution.result?.rows[2]).toMatchObject({ inviterEmail: fixture.memberOneEmail, isActive: false });
    expect(firstExecution.graph.nodes.some((node) => node.occurrenceId === "member-user"
      && node.identity?.values[0] === fixture.memberTwoId)).toBe(true);
    expect(firstExecution.graph.nodes.some((node) => node.occurrenceId === "inviter-user"
      && node.identity?.values[0] === fixture.memberTwoId)).toBe(true);
    expect(firstExecution.diagnostics.statements.filter((statement) => statement.purpose === "scenario")).toHaveLength(1);

    await assertRunIdentity({ page, workspace, copy: explorerCopy, id: firstExecution.run.id });
    const resultPanel = await openWorkspacePanel({ page, workspace, copy: explorerCopy, panel: "results" });
    const records = resultPanel.getByRole("region", { name: explorerCopy.resultTable, exact: true });
    await records.getByRole("row").filter({ hasText: fixture.memberOneEmail }).first().waitFor({ state: "visible" });
    await records.getByText(fixture.memberThreeEmail, { exact: true }).waitFor({ state: "visible" });
    await closeWorkspacePanel({ page, workspace, copy: explorerCopy, panel: "results", region: resultPanel });
    const canvas = workspace.getByRole("region", { name: explorerCopy.canvas, exact: true });
    await clickHydratedLocator(canvas.getByText(explorerCopy.modes.data, { exact: true }));
    const memberNode = canvas.locator("button.explorer-node-title").filter({ hasText: fixture.memberOneEmail }).first();
    await memberNode.waitFor({ state: "visible" });
    await focusGraphNode({ page, node: canvas.locator(".react-flow__node").filter({
      has: page.locator("button.explorer-node-title").filter({ hasText: fixture.memberOneEmail }),
    }).first() });
    await clickHydratedLocator(memberNode);
    const details = await openWorkspacePanel({ page, workspace, copy: explorerCopy, panel: "details" });
    await clickHydratedLocator(details.getByRole("button").filter({ hasText: fixture.memberOneEmail }));
    await details.getByText(messages.Client.Admin.DatabaseDictionary.fields.email, { exact: true }).waitFor({ state: "visible" });
    await details.getByText(fixture.memberOneEmail, { exact: true }).first().waitFor({ state: "visible" });
    await captureWorkspaceCheckpoint({ page, name: "team-record-details-1440x768" });
    await closeWorkspacePanel({ page, workspace, copy: explorerCopy, panel: "details", region: details });

    const indexUse = firstExecution.diagnostics.plans.flatMap((plan) => plan.nodes)
      .find((node) => node.kind === "search" && node.indexName !== null);
    expect(indexUse).toBeDefined();
    await clickHydratedLocator(canvas.getByText(explorerCopy.modes.plan, { exact: true }));
    const planNode = canvas.locator("button.explorer-node-title").filter({ hasText: indexUse?.indexName ?? "" }).first();
    await planNode.waitFor({ state: "visible" });
    await focusGraphNode({ page, node: canvas.locator(".react-flow__node").filter({
      has: page.locator("button.explorer-node-title").filter({ hasText: indexUse?.indexName ?? "" }),
    }).first() });
    await clickHydratedLocator(planNode);
    const planDetails = await openWorkspacePanel({ page, workspace, copy: explorerCopy, panel: "details" });
    await planDetails.getByText(indexUse?.indexName ?? "", { exact: true }).waitFor({ state: "visible" });
    await assertNoHorizontalOverflow({ page, workspace });
    await captureWorkspaceCheckpoint({ page, name: "team-plan-1440x768" });
    await closeWorkspacePanel({ page, workspace, copy: explorerCopy, panel: "details", region: planDetails });

    const navigation = await openWorkspacePanel({ page, workspace, copy: explorerCopy, panel: "entities" });
    await fillHydratedField({ field: navigation.getByLabel(explorerCopy.searchEntities, { exact: true }), value: "scheduled_job" });
    const translateExplorer = await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Admin.DatabaseExplorer" });
    const scheduledJobsEntity = navigation.getByRole("checkbox", {
      name: translateExplorer("toggleEntity", { entity: "scheduled_job" }), exact: true,
    });
    await clickHydratedLocator(scheduledJobsEntity);
    await expect.poll(() => scheduledJobsEntity.isChecked()).toBe(true);
    expect(explorerRequests).toBe(1);
    await closeWorkspacePanel({ page, workspace, copy: explorerCopy, panel: "entities", region: navigation });

    await showParameters({ workspace, copy: explorerCopy });
    await fillHydratedField({ field: limit, value: "2" });
    await hideParameters({ page, workspace, copy: explorerCopy });
    await workspace.getByText(explorerCopy.previousRun, { exact: true }).waitFor({ state: "visible" });
    const secondResponsePromise = page.waitForResponse((response) => new URL(response.url()).pathname === endpoint
      && response.request().method() === "POST");
    await clickHydratedLocator(workspace.getByRole("button", { name: explorerCopy.run, exact: true }));
    const secondResponse = await secondResponsePromise;
    expect(secondResponse.status()).toBe(200);
    const secondExecution = await secondResponse.json() as DatabaseScenarioExecution;
    expect(secondExecution.run.id).not.toBe(firstExecution.run.id);
    expect(secondExecution.result?.rows.map((row) => row.membershipId)).toEqual(expectedMembershipIds.slice(0, 2));
    await assertRunIdentity({ page, workspace, copy: explorerCopy, id: secondExecution.run.id });
    const updatedPanel = await openWorkspacePanel({ page, workspace, copy: explorerCopy, panel: "results" });
    const updatedRecords = updatedPanel.getByRole("region", { name: explorerCopy.resultTable, exact: true });
    await updatedRecords.getByText(fixture.memberOneEmail, { exact: true }).first().waitFor({ state: "visible" });
    await expect.poll(() => updatedRecords.getByText(fixture.memberThreeEmail, { exact: true }).isVisible()).toBe(false);
    expect(explorerRequests).toBe(2);
    expect(errors).toEqual([]);

    for (const locale of ENABLED_LOCALES) {
      const localizedMessages = await loadCatalog(locale);
      const localizedContext = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
      await localizedContext.addCookies([{ name: SESSION_COOKIE_NAME, value: session, url: baseUrl }]);
      await localizedContext.addInitScript(() => localStorage.setItem("theme", "dark"));
      const localizedPage = await localizedContext.newPage();
      const localeErrors: string[] = [];
      localizedPage.on("pageerror", (error) => localeErrors.push(error.message));
      const localePath = localizedPathname({ pathname: databasePath, locale });
      await localizedPage.goto(new URL(`${localePath}?inspector=explore`, baseUrl).href);
      const localizedTab = localizedPage.getByRole("tab", { name: localizedMessages.Client.Admin.Database.explore, exact: true });
      await localizedTab.waitFor({ state: "visible" });
      await clickHydratedLocator(localizedTab);
      const localizedWorkspace = localizedPage.getByRole("region", {
        name: localizedMessages.Client.Admin.DatabaseExplorer.workspace, exact: true,
      });
      await localizedWorkspace.waitFor({ state: "visible" });
      await expect.poll(() => localizedPage.locator("html").evaluate((node) => node.classList.contains("dark"))).toBe(true);
      const width = await localizedWorkspace.evaluate((node) => ({ client: node.clientWidth, scroll: node.scrollWidth }));
      expect(width.scroll).toBeLessThanOrEqual(width.client);
      await assertFirstScreenWorkspace({ page: localizedPage, workspace: localizedWorkspace, copy: localizedMessages.Client.Admin.DatabaseExplorer });
      await captureWorkspaceCheckpoint({ page: localizedPage, name: "first-screen-" + locale + "-dark-390x844" });
      expect(localeErrors).toEqual([]);
      await localizedContext.close();
    }
  } finally {
    await browser?.close();
    await deleteFixture({ fixture });
  }
}, scaleE2ETimeout(120_000));

test("real pending scheduled jobs preserve local dates as ISO parameters and Unix-second D1 bindings", async () => {
  const fixture = makeScheduledFixture();
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    await seedScheduledFixture({ fixture });
    const before = await readScheduledFixture({ fixture });
    const session = await getAdministratorCookie();
    browser = await chromium.launch({ headless: true });
    const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
    const context = await browser.newContext({ viewport: WORKSPACE_VIEWPORTS[0], timezoneId: "Asia/Kathmandu" });
    await context.addInitScript(() => localStorage.setItem("theme", "light"));
    await context.addCookies([{ name: SESSION_COOKIE_NAME, value: session, url: baseUrl }]);
    const page = await context.newPage();
    const messages = await loadCatalog(DEFAULT_LOCALE);
    const copy = messages.Client.Admin.DatabaseExplorer;
    const scenarios = messages.Client.Admin.DatabaseScenarios;
    const path = localizedPathname({ pathname: databasePath, locale: DEFAULT_LOCALE });
    const endpoint = explorePath;
    await page.goto(new URL(path + "?inspector=explore", baseUrl).href);
    const workspace = page.getByRole("region", { name: copy.workspace, exact: true });
    await workspace.waitFor({ state: "visible" });
    const scenario = selectTrigger({ page, name: copy.scenario });
    try {
      await clickHydratedLocator(scenario);
    } catch (error) {
      const state = await page.locator("html").evaluate(() => Array.from(document.querySelectorAll(".explorer-scenario-control")).slice(0, 8).map((control) => ({
        label: control.querySelector("label")?.textContent,
        labelFor: control.querySelector("label")?.htmlFor,
        visible: control.getClientRects().length > 0,
        selects: Array.from(control.querySelectorAll(".ant-select, [role=combobox]")).slice(0, 8).map((node) => ({
          tag: node.tagName,
          id: node.id,
          role: node.getAttribute("role"),
          label: node.getAttribute("aria-label"),
          labelledBy: node.getAttribute("aria-labelledby"),
          nativeLabels: node instanceof HTMLInputElement ? Array.from(node.labels ?? [], (label) => label.textContent) : [],
          connected: node.isConnected,
          visible: node.getClientRects().length > 0,
          display: getComputedStyle(node).display,
          visibility: getComputedStyle(node).visibility,
          reactProps: Object.keys(node).some((key) => key.startsWith("__reactProps$")),
          reactFiber: Object.keys(node).some((key) => key.startsWith("__reactFiber$")),
        })),
      })));
      await mkdir(WORKSPACE_EVIDENCE_DIRECTORY, { recursive: true });
      await writeFile(WORKSPACE_EVIDENCE_DIRECTORY + "/scheduled-scenario-control.json", JSON.stringify(state, null, 2));
      throw error;
    }
    await clickHydratedLocator(page.locator(".ant-select-dropdown:visible").getByText(scenarios["scheduled-jobs"].title, { exact: true }));
    await showParameters({ workspace, copy });
    const type = selectTrigger({ page, name: scenarios.parameters.type.label });
    await clickHydratedLocator(type);
    await clickHydratedLocator(page.locator(".ant-select-dropdown:visible").getByText(fixture.type, { exact: true }));
    const from = page.getByLabel(scenarios.parameters.from.label, { exact: true });
    const until = page.getByLabel(scenarios.parameters.until.label, { exact: true });
    expect(await from.getAttribute("type")).toBe("datetime-local");
    expect(await until.getAttribute("type")).toBe("datetime-local");
    await fillHydratedField({ field: from, value: fixture.fromLocal });
    await fillHydratedField({ field: until, value: fixture.untilLocal });
    await fillHydratedField({ field: page.getByLabel(scenarios.parameters.limit.label, { exact: true }), value: "2" });
    await hideParameters({ page, workspace, copy });
    const responsePromise = page.waitForResponse((response) => new URL(response.url()).pathname === endpoint
      && response.request().method() === "POST");
    await clickHydratedLocator(workspace.getByRole("button", { name: copy.runWithPlan, exact: true }));
    const response = await responsePromise;
    expect(response.status()).toBe(200);
    expect(response.headers()["x-test-fixture"]).toBeUndefined();
    expect(response.headers()["cache-control"]).toContain("no-store");
    const parameters = { type: fixture.type, from: fixture.fromIso, until: fixture.untilIso, limit: "2" };
    expect(response.request().postDataJSON()).toMatchObject({ id: "scheduled-jobs", parameters, diagnostics: "metrics-and-plan" });
    const execution = await response.json() as DatabaseScenarioExecution;
    expect(execution.run.status).toBe("completed");
    expect(execution.run.parameters).toEqual(parameters);
    expect(execution.result?.rows.map((row) => row.id)).toEqual(fixture.jobs.slice(1, 3).map((job) => job.id));
    expect(execution.result?.rows.map((row) => row.runAt)).toEqual([fixture.fromIso, new Date(fixture.start + 60_000).toISOString()]);
    expect(execution.result?.truncated).toBe(false);
    const statements = execution.diagnostics.statements.filter((statement) => statement.purpose === "scenario");
    expect(statements).toHaveLength(1);
    expect(statements[0].parameters).toEqual([fixture.type, fixture.start / 1000, (fixture.start + 120_000) / 1000, 3]);
    expect(execution.queryGraph.occurrences.some((occurrence) => occurrence.entityId === "scheduled_job")).toBe(true);
    await assertRunIdentity({ page, workspace, copy, id: execution.run.id });
    const resultPanel = await openWorkspacePanel({ page, workspace, copy, panel: "results" });
    const records = resultPanel.getByRole("region", { name: copy.resultTable, exact: true });
    for (const job of fixture.jobs.slice(1, 3)) {
      await records.getByText(job.id, { exact: true }).waitFor({ state: "visible" });
    }
    expect(await workspace.getByText(copy.previousRun, { exact: true }).isVisible()).toBe(false);
    expect(await readScheduledFixture({ fixture })).toBe(before);
  } finally {
    await browser?.close();
    await queryLocalD1({ sql: "DELETE FROM scheduled_job WHERE id IN (" + fixture.jobs.map(({ id }) => sqlStringLiteral(id)).join(",") + ")" });
    expect(await readScheduledFixture({ fixture })).toBe("");
  }
}, scaleE2ETimeout(90_000));

test("mobile disclosures retain a real run, selected record, graph position and keyboard focus", async () => {
  const fixture = makeFixture();
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    await seedFixture({ fixture });
    const session = await getAdministratorCookie();
    browser = await chromium.launch({ headless: true });
    const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
    const context = await browser.newContext({ viewport: WORKSPACE_VIEWPORTS[2], timezoneId: "UTC", hasTouch: true });
    await context.addInitScript(() => localStorage.setItem("theme", "light"));
    await context.addCookies([{ name: SESSION_COOKIE_NAME, value: session, url: baseUrl }]);
    const page = await context.newPage();
    const messages = await loadCatalog(DEFAULT_LOCALE);
    const copy = messages.Client.Admin.DatabaseExplorer;
    const scenarios = messages.Client.Admin.DatabaseScenarios;
    const path = localizedPathname({ pathname: databasePath, locale: DEFAULT_LOCALE });
    const endpoint = explorePath;
    let executions = 0;
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === endpoint && request.method() === "POST") {
        executions += 1;
      }
    });
    await page.goto(new URL(path + "?inspector=explore", baseUrl).href);
    const workspace = page.getByRole("region", { name: copy.workspace, exact: true });
    await workspace.waitFor({ state: "visible" });
    await showParameters({ workspace, copy });
    await fillHydratedField({ field: page.getByLabel(scenarios.parameters.teamId.label, { exact: true }), value: fixture.teamId });
    await fillHydratedField({ field: page.getByLabel(scenarios.parameters.limit.label, { exact: true }), value: "3" });
    await hideParameters({ page, workspace, copy });
    const responsePromise = page.waitForResponse((response) => new URL(response.url()).pathname === endpoint
      && response.request().method() === "POST");
    await clickHydratedLocator(workspace.getByRole("button", { name: copy.runWithPlan, exact: true }));
    const response = await responsePromise;
    expect(response.status()).toBe(200);
    expect(response.headers()["x-test-fixture"]).toBeUndefined();
    const execution = await response.json() as DatabaseScenarioExecution;
    expect(execution.run.status).toBe("completed");
    expect(execution.result?.rows.map((row) => row.membershipId)).toEqual(fixture.memberships.slice(0, 3).map(({ id }) => id));
    await assertRunIdentity({ page, workspace, copy, id: execution.run.id });
    const entities = workspace.getByRole("button", { name: copy.entities, exact: true });
    const details = workspace.getByRole("button", { name: copy.details, exact: true });
    const results = workspace.getByRole("button", { name: copy.results, exact: true });
    const translate = await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Admin.DatabaseExplorer" });
    const entityLabel = translate("toggleEntity", { entity: "scheduled_job" });
    const entityDialog = await openDisclosure({ page, trigger: entities, label: copy.entities });
    await fillHydratedField({ field: entityDialog.getByLabel(copy.searchEntities, { exact: true }), value: "scheduled_job" });
    await clickHydratedLocator(entityDialog.getByRole("checkbox", { name: entityLabel, exact: true }));
    await closeDisclosure({ page, dialog: entityDialog, trigger: entities });
    const canvas = workspace.getByRole("region", { name: copy.canvas, exact: true });
    await clickHydratedLocator(canvas.getByText(copy.modes.data, { exact: true }));
    const recordsDialog = await openDisclosure({ page, trigger: results, label: copy.results });
    const records = recordsDialog.getByRole("region", { name: copy.resultTable, exact: true });
    await clickHydratedLocator(records.getByRole("row").filter({ hasText: fixture.memberThreeEmail }));
    await expect.poll(() => records.getByRole("row").filter({ hasText: fixture.memberThreeEmail }).getByRole("radio").isChecked()).toBe(true);
    await closeDisclosure({ page, dialog: recordsDialog, trigger: results });
    const member = canvas.locator("button.explorer-node-title").filter({ hasText: fixture.memberThreeEmail }).first();
    const node = canvas.locator(".react-flow__node").filter({
      has: page.locator("button.explorer-node-title").filter({ hasText: fixture.memberThreeEmail }),
    });
    await focusGraphNode({ page, node });
    if (await node.locator("article").getAttribute("aria-current") !== "true") {
      await clickHydratedLocator(member);
    }
    await expect.poll(() => node.locator("article").getAttribute("aria-current")).toBe("true");
    const nodeDetails = page.getByRole("dialog", { name: copy.details, exact: true });
    expect(await nodeDetails.isVisible()).toBe(false);
    await clickHydratedLocator(member);
    await nodeDetails.waitFor({ state: "visible" });
    await expect.poll(() => nodeDetails.evaluate((element) => element.contains(document.activeElement))).toBe(true);
    await nodeDetails.getByText(fixture.memberThreeEmail, { exact: true }).first().waitFor({ state: "visible" });
    await closeDisclosure({ page, dialog: nodeDetails, trigger: member, disclosureTrigger: details });
    await node.focus();
    const originalPosition = await node.getAttribute("style");
    await node.press("ArrowRight");
    await expect.poll(() => node.getAttribute("style")).not.toBe(originalPosition);
    await clickHydratedLocator(node.getByRole("button", { name: copy.pin, exact: true }));
    await clickHydratedLocator(node.getByRole("button", { name: copy.collapseNode, exact: true }));
    const position = await node.evaluate((element) => element.style.transform);
    const viewport = await canvas.locator(".react-flow__viewport").getAttribute("style");
    for (const [trigger, label, name] of [
      [entities, copy.entities, "entities"], [details, copy.details, "details"], [results, copy.results, "results"],
    ] as const) {
      const dialog = await openDisclosure({ page, trigger, label });
      if (label === copy.entities) {
        expect(await dialog.getByRole("checkbox", { name: entityLabel, exact: true }).isChecked()).toBe(true);
      } else if (label === copy.details) {
        await dialog.getByText(fixture.memberThreeEmail, { exact: true }).first().waitFor({ state: "visible" });
      } else {
        const selected = dialog.getByRole("region", { name: copy.resultTable, exact: true })
          .getByRole("row").filter({ hasText: fixture.memberThreeEmail });
        expect(await selected.getByRole("radio").isChecked()).toBe(true);
      }
      await assertNoHorizontalOverflow({ page, workspace });
      await captureWorkspaceCheckpoint({ page, name: "mobile-" + name + "-open-390x844" });
      await closeDisclosure({ page, dialog, trigger });
      await expect.poll(() => node.evaluate((element) => element.style.transform)).toBe(position);
      await expect.poll(() => canvas.locator(".react-flow__viewport").getAttribute("style")).toBe(viewport);
      expect(await node.getByRole("button", { name: copy.unpin, exact: true }).getAttribute("aria-pressed")).toBe("true");
      expect(await node.getByRole("button", { name: copy.expandNode, exact: true }).getAttribute("aria-expanded")).toBe("false");
      await assertRunIdentity({ page, workspace, copy, id: execution.run.id });
      expect(new URL(page.url()).searchParams.get("explorerMode")).toBe("data");
      expect(executions).toBe(1);
      await assertNoHorizontalOverflow({ page, workspace });
    }
    await captureWorkspaceCheckpoint({ page, name: "mobile-graph-restored-390x844" });
  } finally {
    await browser?.close();
    await deleteFixture({ fixture });
  }
}, scaleE2ETimeout(120_000));

test("[synthetic DTO transport fixture] a plan failure keeps its returned result", async () => {
  const session = await getAdministratorCookie();
  const browser = await chromium.launch({ headless: true });
  try {
    const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addCookies([{ name: SESSION_COOKIE_NAME, value: session, url: baseUrl }]);
    const page = await context.newPage();
    const locale = DEFAULT_LOCALE;
    const messages = await loadCatalog(locale);
    const explorer = messages.Client.Admin.DatabaseExplorer;
    const scenarioCopy = messages.Client.Admin.DatabaseScenarios;
    const endpoint = explorePath;
    await page.route(`**${endpoint}`, async (route) => {
      const input = route.request().postDataJSON() as DatabaseExplorerRequest;
      const execution = await createSyntheticExecution({ input, locale, email: "synthetic-plan@example.test", planState: "failed" });
      await route.fulfill({ status: 200, headers: { "x-test-fixture": "synthetic-dto" }, json: execution });
    });
    const database = localizedPathname({ pathname: databasePath, locale });
    await page.goto(new URL(`${database}?inspector=explore`, baseUrl).href);
    await expect.poll(() => page.getByRole("tab", { name: messages.Client.Admin.Database.explore, exact: true }).getAttribute("aria-selected"), { timeout: scaleE2ETimeout(5_000) }).toBe("true");
    const workspace = page.getByRole("region", { name: explorer.workspace, exact: true });
    await workspace.waitFor({ state: "visible" });
    await showParameters({ workspace, copy: explorer });
    await fillHydratedField({ field: page.getByLabel(scenarioCopy.parameters.teamId.label, { exact: true }), value: "synthetic-team" });
    await hideParameters({ page, workspace, copy: explorer });
    const responsePromise = page.waitForResponse((response) => new URL(response.url()).pathname === endpoint);
    await clickHydratedLocator(workspace.getByRole("button", { name: explorer.runWithPlan, exact: true }));
    const response = await responsePromise;
    expect(response.headers()["x-test-fixture"]).toBe("synthetic-dto");
    expect((await response.json() as DatabaseScenarioExecution).diagnostics.plans[0]?.state).toBe("failed");
    const resultPanel = await openWorkspacePanel({ page, workspace, copy: explorer, panel: "results" });
    const records = resultPanel.getByRole("region", { name: explorer.resultTable, exact: true });
    await records.getByText("synthetic-plan@example.test", { exact: true }).waitFor({ state: "visible" });
    await clickHydratedLocator(resultPanel.getByRole("tab", { name: explorer.diagnostics, exact: true }));
    await resultPanel.getByText(explorer.planState.failed, { exact: true }).waitFor({ state: "visible" });
  } finally {
    await browser.close();
  }
}, scaleE2ETimeout(60_000));

test("[synthetic DTO transport fixture] a delayed older response cannot replace the current run", async () => {
  const session = await getAdministratorCookie();
  const browser = await chromium.launch({ headless: true });
  let releaseOlderResponse: (() => void) | undefined;
  let olderRequestArrived: (() => void) | undefined;
  let olderResponseFinished: (() => void) | undefined;
  const olderResponseGate = new Promise<void>((resolve) => { releaseOlderResponse = resolve; });
  const olderRequest = new Promise<void>((resolve) => { olderRequestArrived = resolve; });
  const olderResponse = new Promise<void>((resolve) => { olderResponseFinished = resolve; });
  try {
    const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addCookies([{ name: SESSION_COOKIE_NAME, value: session, url: baseUrl }]);
    const page = await context.newPage();
    const locale = DEFAULT_LOCALE;
    const messages = await loadCatalog(locale);
    const explorer = messages.Client.Admin.DatabaseExplorer;
    const scenarioCopy = messages.Client.Admin.DatabaseScenarios;
    const endpoint = explorePath;
    await page.route(`**${endpoint}`, async (route: Route) => {
      const input = route.request().postDataJSON() as DatabaseExplorerRequest;
      if (input.parameters.limit === "2") {
        olderRequestArrived?.();
        await olderResponseGate;
        const execution = await createSyntheticExecution({ input, locale, email: "synthetic-old@example.test" });
        await route.fulfill({ status: 200, headers: { "x-test-fixture": "synthetic-dto-delayed" }, json: execution }).catch(() => undefined);
        olderResponseFinished?.();
        return;
      }
      const execution = await createSyntheticExecution({ input, locale, email: "synthetic-current@example.test" });
      await route.fulfill({ status: 200, headers: { "x-test-fixture": "synthetic-dto-current" }, json: execution });
    });
    const database = localizedPathname({ pathname: databasePath, locale });
    await page.goto(new URL(`${database}?inspector=explore`, baseUrl).href);
    await expect.poll(() => page.getByRole("tab", { name: messages.Client.Admin.Database.explore, exact: true }).getAttribute("aria-selected"), { timeout: scaleE2ETimeout(5_000) }).toBe("true");
    const workspace = page.getByRole("region", { name: explorer.workspace, exact: true });
    await workspace.waitFor({ state: "visible" });
    await showParameters({ workspace, copy: explorer });
    await fillHydratedField({ field: page.getByLabel(scenarioCopy.parameters.teamId.label, { exact: true }), value: "synthetic-team" });
    const limit = page.getByLabel(scenarioCopy.parameters.limit.label, { exact: true });
    await fillHydratedField({ field: limit, value: "2" });
    await hideParameters({ page, workspace, copy: explorer });
    await clickHydratedLocator(workspace.getByRole("button", { name: explorer.run, exact: true }));
    await olderRequest;
    await clickHydratedLocator(workspace.getByRole("button", { name: explorer.stopWaiting, exact: true }));
    await showParameters({ workspace, copy: explorer });
    await fillHydratedField({ field: limit, value: "1" });
    await hideParameters({ page, workspace, copy: explorer });
    const currentResponsePromise = page.waitForResponse((response) => new URL(response.url()).pathname === endpoint
      && response.request().postDataJSON().parameters.limit === "1");
    await clickHydratedLocator(workspace.getByRole("button", { name: explorer.run, exact: true }));
    const currentResponse = await currentResponsePromise;
    expect(currentResponse.status()).toBe(200);
    releaseOlderResponse?.();
    await olderResponse;
    const resultPanel = await openWorkspacePanel({ page, workspace, copy: explorer, panel: "results" });
    const records = resultPanel.getByRole("region", { name: explorer.resultTable, exact: true });
    await records.getByText("synthetic-current@example.test", { exact: true }).waitFor({ state: "visible" });
    await expect.poll(() => records.getByText("synthetic-old@example.test", { exact: true }).isVisible()).toBe(false);
  } finally {
    releaseOlderResponse?.();
    await browser.close();
  }
}, scaleE2ETimeout(60_000));

async function captureWorkspaceCheckpoint({ page, name }: { page: Page; name: string }): Promise<void> {
  await mkdir(WORKSPACE_EVIDENCE_DIRECTORY, { recursive: true });
  const selectors = [".database-explorer", ".database-explorer-header", ".database-explorer-body", ".explorer-flow"];
  const regions = Object.fromEntries(await Promise.all(selectors.map(async (selector) => [
    selector, await page.locator(selector).evaluate(measureVisibleRegion),
  ])));
  const geometry = await page.evaluate(() => {
    return { viewport: { width: window.innerWidth, height: window.innerHeight }, scrollY: window.scrollY,
      theme: document.documentElement.classList.contains("dark") ? "dark" : "light" };
  });
  const styles = await page.evaluate(() => {
    const selectors = [".database-explorer", ".database-explorer-body", ".explorer-relationship-canvas", ".explorer-flow"];
    return {
      elements: selectors.map((selector) => {
        const element = document.querySelector(selector);
        const style = element && getComputedStyle(element);
        return { selector, display: style?.display, height: style?.height, minHeight: style?.minHeight, flowMinimum: style?.getPropertyValue("--explorer-flow-min-height"), gridRows: style?.gridTemplateRows };
      }),
      sheets: Array.from(document.styleSheets, (sheet) => sheet.href),
      resources: performance.getEntriesByType("resource").filter((entry) => /\.(?:js|css)(?:\?|$)/.test(entry.name)).map((entry) => ({ path: new URL(entry.name).pathname, duration: entry.duration, end: entry.startTime + entry.duration })),
    };
  });
  await writeFile(WORKSPACE_EVIDENCE_DIRECTORY + "/" + name + ".json", JSON.stringify({ name, ...geometry, regions, styles }, null, 2));
  await page.screenshot({ path: WORKSPACE_EVIDENCE_DIRECTORY + "/" + name + ".png", fullPage: false, animations: "disabled" });
}

async function assertFirstScreenWorkspace({ page, workspace, copy }: {
  page: Page;
  workspace: Locator;
  copy: Awaited<ReturnType<typeof loadCatalog>>["Client"]["Admin"]["DatabaseExplorer"];
}): Promise<void> {
  const flow = workspace.getByRole("region", { name: copy.canvas, exact: true }).locator(".explorer-flow");
  await flow.waitFor({ state: "visible" });
  await expect.poll(async () => (await flow.evaluate(measureVisibleRegion)).visibleHeight).toBeGreaterThanOrEqual(MIN_VISIBLE_CANVAS_HEIGHT);
  const flowBounds = await flow.evaluate(measureVisibleRegion);
  expect(flowBounds.visibleWidth).toBeGreaterThanOrEqual(flowBounds.width - 1);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(await workspace.getByRole("combobox", { name: copy.scenario, exact: true }).isEnabled()).toBe(true);
  for (const control of [selectTrigger({ page, name: copy.scenario }),
    workspace.getByRole("button", { name: copy.run, exact: true })]) {
    expect(await control.isEnabled()).toBe(true);
    const bounds = await control.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, width: window.innerWidth, height: window.innerHeight };
    });
    expect(bounds.top).toBeGreaterThanOrEqual(0);
    expect(bounds.bottom).toBeLessThanOrEqual(bounds.height);
    expect(bounds.left).toBeGreaterThanOrEqual(0);
    expect(bounds.right).toBeLessThanOrEqual(bounds.width);
    await control.click({ trial: true });
  }
  await assertNoHorizontalOverflow({ page, workspace });
}

function selectTrigger({ page, name }: { page: Page; name: string }): Locator {
  return page.locator(".ant-select").filter({ has: page.getByRole("combobox", { name, exact: true }) });
}

function measureVisibleRegion(node: Element) {
  const rect = node.getBoundingClientRect();
  let left = Math.max(rect.left, 0);
  let right = Math.min(rect.right, window.innerWidth);
  let top = Math.max(rect.top, 0);
  let bottom = Math.min(rect.bottom, window.innerHeight);
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    const styles = getComputedStyle(parent);
    const bounds = parent.getBoundingClientRect();
    if (styles.overflowX !== "visible") {
      left = Math.max(left, bounds.left + parent.clientLeft);
      right = Math.min(right, bounds.left + parent.clientLeft + parent.clientWidth);
    }
    if (styles.overflowY !== "visible") {
      top = Math.max(top, bounds.top + parent.clientTop);
      bottom = Math.min(bottom, bounds.top + parent.clientTop + parent.clientHeight);
    }
  }
  const visibleWidth = Math.max(0, right - left);
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height,
    visibleWidth, visibleHeight: visibleWidth > 0 ? Math.max(0, bottom - top) : 0 };
}

async function assertNoHorizontalOverflow({ page, workspace }: { page: Page; workspace: Locator }): Promise<void> {
  const documentBounds = await page.evaluate(() => ({
    width: window.innerWidth, html: document.documentElement.scrollWidth, body: document.body.scrollWidth,
  }));
  expect(documentBounds.html).toBeLessThanOrEqual(documentBounds.width);
  expect(documentBounds.body).toBeLessThanOrEqual(documentBounds.width);
  const bounds = await workspace.evaluate((node) => ({ client: node.clientWidth, scroll: node.scrollWidth }));
  expect(bounds.scroll).toBeLessThanOrEqual(bounds.client);
}

async function openDisclosure({ page, trigger, label }: { page: Page; trigger: Locator; label: string }): Promise<Locator> {
  await trigger.focus();
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog", { name: label, exact: true });
  await dialog.waitFor({ state: "visible" });
  await expect.poll(() => dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  expect(await trigger.getAttribute("aria-expanded")).toBe("true");
  return dialog;
}

async function closeDisclosure({ page, dialog, trigger, disclosureTrigger = trigger }: {
  page: Page; dialog: Locator; trigger: Locator; disclosureTrigger?: Locator;
}): Promise<void> {
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await expect.poll(() => trigger.evaluate((element) => element === document.activeElement)).toBe(true);
  expect(await disclosureTrigger.getAttribute("aria-expanded")).toBe("false");
}

async function openWorkspacePanel({ page, workspace, copy, panel }: WorkspacePanelContext): Promise<Locator> {
  const trigger = workspace.getByRole("button", { name: copy[panel], exact: true });
  if (await trigger.getAttribute("aria-expanded") !== "true") {
    await clickHydratedLocator(trigger);
  }
  const region = await trigger.getAttribute("aria-haspopup") === "dialog"
    ? page.getByRole("dialog", { name: copy[panel], exact: true })
    : panel === "results" ? workspace.locator('[data-region="results"]')
      : workspace.getByRole("complementary", { name: copy[panel], exact: true });
  await region.waitFor({ state: "visible" });
  expect(await trigger.getAttribute("aria-expanded")).toBe("true");
  return region;
}

async function closeWorkspacePanel({ page, workspace, copy, panel, region }: WorkspacePanelContext & { region: Locator }): Promise<void> {
  const trigger = workspace.getByRole("button", { name: copy[panel], exact: true });
  if (await trigger.getAttribute("aria-haspopup") === "dialog") {
    await closeDisclosure({ page, dialog: region, trigger });
  } else {
    await clickHydratedLocator(trigger);
    await region.waitFor({ state: "hidden" });
    expect(await trigger.getAttribute("aria-expanded")).toBe("false");
  }
}

async function assertRunIdentity({ page, workspace, copy, id }: {
  page: Page;
  workspace: Locator;
  copy: Awaited<ReturnType<typeof loadCatalog>>["Client"]["Admin"]["DatabaseExplorer"];
  id: string;
}): Promise<void> {
  const identity = workspace.getByTitle(id, { exact: true });
  await identity.waitFor({ state: "attached" });
  expect(await identity.getAttribute("title")).toBe(id);
  expect(await identity.locator("code").textContent()).toBe(id.slice(-8));
  if (!await identity.isVisible()) {
    const summary = workspace.getByRole("button", { name: copy.executionSummary, exact: true });
    await clickHydratedLocator(summary);
    const fullIdentity = page.getByRole("tooltip").filter({ has: page.getByText(id, { exact: true }) })
      .getByText(id, { exact: true });
    await fullIdentity.waitFor({ state: "visible" });
    expect((await fullIdentity.innerText()).trim()).toBe(id);
    await clickHydratedLocator(summary);
    await fullIdentity.waitFor({ state: "hidden" });
  }
}

async function focusGraphNode({ page, node }: { page: Page; node: Locator }): Promise<void> {
  await page.keyboard.press("Tab");
  await node.focus();
}

async function hideParameters({ page, workspace, copy }: {
  page: Page;
  workspace: Locator;
  copy: Awaited<ReturnType<typeof loadCatalog>>["Client"]["Admin"]["DatabaseExplorer"];
}): Promise<void> {
  const toggle = workspace.getByRole("button", { name: copy.parameters, exact: false });
  if (await toggle.isVisible() && await toggle.getAttribute("aria-expanded") === "true") {
    const parameters = page.getByRole("dialog", { name: copy.parameters, exact: true });
    await clickHydratedLocator(parameters.getByRole("button", { name: copy.closePanel, exact: true }));
    await parameters.waitFor({ state: "hidden" });
    await expect.poll(() => toggle.evaluate((element) => element === document.activeElement)).toBe(true);
  }
}

async function showParameters({ workspace, copy }: {
  workspace: Locator;
  copy: Awaited<ReturnType<typeof loadCatalog>>["Client"]["Admin"]["DatabaseExplorer"];
}): Promise<void> {
  const toggle = workspace.getByRole("button", { name: copy.parameters, exact: false });
  if (await toggle.isVisible()) {
    if (await toggle.getAttribute("aria-expanded") === "false") {
      await clickHydratedLocator(toggle);
    }
    await workspace.page().getByRole("dialog", { name: copy.parameters, exact: true }).waitFor({ state: "visible" });
  }
}

function makeScheduledFixture() {
  const run = crypto.randomUUID();
  // A unique future minute avoids the scheduler and unrelated jobs without clearing shared rows.
  const minute = Number.parseInt(run.slice(0, 8), 16) % (365 * 24 * 60);
  const start = Date.UTC(2035, 0, 1) + minute * 60_000;
  const type = SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY;
  const jobs = [-60_000, 0, 60_000, 120_000, 60_000].map((offset, index) => ({
    id: "sjob_explorer_" + run + "_" + index,
    dedupeKey: "explorer-" + run + "-" + index,
    type: index === 4 ? SCHEDULED_JOB_TYPES.EMAIL_SEND : type,
    runAt: start + offset,
  }));
  return {
    run, start, type, jobs,
    fromIso: new Date(start).toISOString(),
    untilIso: new Date(start + 120_000).toISOString(),
    fromLocal: new Date(start + SCHEDULED_JOB_TIMEZONE_OFFSET_MINUTES * 60_000).toISOString().slice(0, 16),
    untilLocal: new Date(start + 120_000 + SCHEDULED_JOB_TIMEZONE_OFFSET_MINUTES * 60_000).toISOString().slice(0, 16),
  };
}

async function seedScheduledFixture({ fixture }: { fixture: ReturnType<typeof makeScheduledFixture> }): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  const rows = fixture.jobs.map((job) => "(" + [sqlStringLiteral(job.id), now, now, 0, sqlStringLiteral(job.type),
    sqlStringLiteral(job.dedupeKey), sqlStringLiteral(JSON.stringify({ entryId: "explorer-" + fixture.run })), job.runAt / 1000].join(",") + ")");
  await queryLocalD1({ sql: "INSERT INTO scheduled_job (id, createdAt, updatedAt, updateCounter, type, dedupeKey, payload, runAt) VALUES " + rows.join(",") });
}

async function readScheduledFixture({ fixture }: { fixture: ReturnType<typeof makeScheduledFixture> }): Promise<string> {
  return queryLocalD1({ sql: "SELECT id, type, dedupeKey, payload, runAt, updatedAt, updateCounter FROM scheduled_job WHERE id IN ("
    + fixture.jobs.map(({ id }) => sqlStringLiteral(id)).join(",") + ") ORDER BY id" });
}

async function getAdministratorCookie(): Promise<string> {
  await signInWithPassword({ email: SEEDED_ADMIN_EMAIL, password: SEEDED_USER_PASSWORD });
  const session = await getAppCookie(SESSION_COOKIE_NAME);
  if (!session) {
    throw new Error("Expected an administrator session cookie.");
  }
  return session;
}

function makeFixture() {
  const run = crypto.randomUUID();
  const teamId = `team_explorer_${run}`;
  const otherTeamId = `team_explorer_other_${run}`;
  const memberOneId = `usr_explorer_one_${run}`;
  const memberTwoId = `usr_explorer_two_${run}`;
  const memberThreeId = `usr_explorer_three_${run}`;
  const memberOneEmail = `explorer-one-${run}@example.test`;
  const memberTwoEmail = `explorer-two-${run}@example.test`;
  const memberThreeEmail = `explorer-three-${run}@example.test`;
  const memberships = [
    { id: `tmem_${run}_01`, teamId, userId: memberOneId, invitedBy: memberTwoId, isActive: 1 },
    { id: `tmem_${run}_02`, teamId, userId: memberTwoId, invitedBy: null, isActive: 1 },
    { id: `tmem_${run}_03`, teamId, userId: memberThreeId, invitedBy: memberOneId, isActive: 0 },
    { id: `tmem_${run}_04`, teamId: otherTeamId, userId: memberOneId, invitedBy: null, isActive: 1 },
  ];
  return { run, teamId, otherTeamId, memberOneId, memberTwoId, memberThreeId, memberOneEmail, memberTwoEmail, memberThreeEmail, memberships };
}

async function seedFixture({ fixture }: { fixture: ReturnType<typeof makeFixture> }): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  const teams = [
    [fixture.teamId, `Explorer ${fixture.run}`, `explorer-${fixture.run}`],
    [fixture.otherTeamId, `Other ${fixture.run}`, `explorer-other-${fixture.run}`],
  ] as const;
  for (const [id, name, slug] of teams) {
    await queryLocalD1({ sql: `INSERT INTO team (id, createdAt, updatedAt, updateCounter, name, slug)
      VALUES (${sqlStringLiteral(id)}, ${now}, ${now}, 0, ${sqlStringLiteral(name)}, ${sqlStringLiteral(slug)})` });
  }
  const users = [
    [fixture.memberOneId, fixture.memberOneEmail, "Member One"],
    [fixture.memberTwoId, fixture.memberTwoEmail, "Member Two"],
    [fixture.memberThreeId, fixture.memberThreeEmail, "Member Three"],
  ] as const;
  for (const [id, email, firstName] of users) {
    await queryLocalD1({ sql: `INSERT INTO user (id, createdAt, updatedAt, updateCounter, firstName, lastName, email, role)
      VALUES (${sqlStringLiteral(id)}, ${now}, ${now}, 0, ${sqlStringLiteral(firstName)}, 'Fixture', ${sqlStringLiteral(email)}, 'user')` });
  }
  const membershipRows = fixture.memberships.map((membership) => `(${sqlStringLiteral(membership.id)}, ${now}, ${now}, 0,
    ${sqlStringLiteral(membership.teamId)}, ${sqlStringLiteral(membership.userId)}, 'member',
    ${membership.invitedBy === null ? "NULL" : sqlStringLiteral(membership.invitedBy)}, ${membership.isActive})`).join(",");
  await queryLocalD1({ sql: `INSERT INTO team_membership (id, createdAt, updatedAt, updateCounter, teamId, userId, roleId, invitedBy, isActive)
    VALUES ${membershipRows}` });
}

async function deleteFixture({ fixture }: { fixture: ReturnType<typeof makeFixture> }): Promise<void> {
  await queryLocalD1({ sql: `DELETE FROM team_membership WHERE id IN (${fixture.memberships.map(({ id }) => sqlStringLiteral(id)).join(",")})` });
  await queryLocalD1({ sql: `DELETE FROM team WHERE id IN (${sqlStringLiteral(fixture.teamId)}, ${sqlStringLiteral(fixture.otherTeamId)})` });
  await queryLocalD1({ sql: `DELETE FROM user WHERE id IN (${sqlStringLiteral(fixture.memberOneId)}, ${sqlStringLiteral(fixture.memberTwoId)}, ${sqlStringLiteral(fixture.memberThreeId)})` });
}

async function createSyntheticExecution({ input, locale, email, planState = "not_requested" }: {
  input: DatabaseExplorerRequest;
  locale: Locale;
  email: string;
  planState?: "failed" | "not_requested";
}): Promise<DatabaseScenarioExecution> {
  const messages = await loadCatalog(locale);
  const scenario = messages.Client.Admin.DatabaseScenarios;
  const keys = TEAM_RESULT_KEYS;
  const columns = keys.map((key) => ({ key, ...scenario.columns[key] }));
  const rows = [{ teamId: input.parameters.teamId, teamName: "Synthetic team", membershipId: "synthetic-membership",
    membershipTeamId: input.parameters.teamId, membershipUserId: "synthetic-member", membershipInvitedBy: null,
    isActive: true, roleId: "member", memberUserId: "synthetic-member", memberEmail: email, inviterUserId: null, inviterEmail: null }];
  return {
    run: { id: `synthetic-run-${input.requestId}`, requestId: input.requestId, scenarioId: input.id, parameters: input.parameters,
      startedAt: new Date(0).toISOString(), completedAt: new Date(0).toISOString(), scenarioWallMs: 0,
      status: "completed", failureCode: null, source: "synthetic-dto-fixture" },
    result: { columns, rows, executedAt: new Date(0).toISOString(), truncated: false, source: "synthetic-dto-fixture" },
    queryGraph: { rootOccurrenceId: null, occurrences: [], joins: [], outputs: [], coverage: "partial" },
    graph: { nodes: [], edges: [], coverage: "unavailable", truncated: false },
    diagnostics: { statements: [], plans: planState === "failed" ? [{ statementId: "synthetic-statement", state: planState,
      collectedAt: new Date(0).toISOString(), nodes: [], raw: [], reason: "PLAN_FAILED" }] : [],
      metricsCoverage: "unavailable", planCoverage: planState === "failed" ? "unavailable" : "not_requested", reasons: [],
      summary: { observedStatementCount: 0, rowsRead: null, rowsWritten: null, sqlDurationMs: null,
        returnedSqlRows: 1, diagnosticRowsRead: null, diagnosticWallMs: 0 } },
  };
}

interface WorkspacePanelContext {
  page: Page;
  workspace: Locator;
  copy: Awaited<ReturnType<typeof loadCatalog>>["Client"]["Admin"]["DatabaseExplorer"];
  panel: "entities" | "details" | "results";
}

