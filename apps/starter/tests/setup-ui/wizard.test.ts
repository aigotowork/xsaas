/** @aiPurpose Exercise the native setup wizard through disposable settings and controlled provider execution. */
import { deepStrictEqual } from "node:assert";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect as expectBrowser, type Browser, type BrowserContext, type Page } from "playwright/test";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";

import { assertAccessibility, scanAccessibility } from "../../../../tools/accessibility/axe.ts";
import { setupFinding, formatSetupFinding, type SetupReport } from "@xsaas/tooling/setup/report.ts";
import { startSetupWizard } from "@xsaas/tooling/setup/ui/server.ts";
import { createEnvironmentSettings, getSetupExecutionEnvironment } from "@xsaas/tooling/setup/ui/settings.ts";
import { createPreparationActions } from "@xsaas/tooling/setup/ui/preparation.ts";
import type { WizardJob } from "@xsaas/tooling/setup/ui/contracts.ts";
import { getEnvironmentSettingsCopy } from "@xsaas/tooling/setup/ui/frontend/components/environment-settings-copy.ts";
import en from "@xsaas/tooling/setup/ui/frontend/messages/en.json";
import zh from "@xsaas/tooling/setup/ui/frontend/messages/zh.json";
import es from "@xsaas/tooling/setup/ui/frontend/messages/es.json";
import preparationCopy from "@xsaas/tooling/setup/ui/frontend/messages/preparation/en.json";

vi.mock("@xsaas/tooling/setup/config.ts", async (original) => ({
  ...await original<typeof import("@xsaas/tooling/setup/config.ts")>(),
  readWorkspaceConfig: () => ({ packageName: "browser-fixture", constantsContent: "", wrangler: {}, localEnv: {} }),
}));

const COPIES = { en, zh, es };
const TARGET = {
  project: "browser-fixture",
  domain: "studio.example.com",
  repo: "example/browser-fixture",
  email: "support@example.com",
  adminEmail: "admin@example.com",
};
const SETTINGS_VALUE = "http://127.0.0.1:7890";
const FINDING = setupFinding({ code: "google.network", kind: "manual" });
const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "mobile", width: 390, height: 844 },
];
let browser: Browser;
let wizard: Awaited<ReturnType<typeof startSetupWizard>>;
let projectRoot: string;
let context: BrowserContext | undefined;
const executions: string[][] = [];
const pageErrors: string[] = [];

beforeAll(async () => {
  projectRoot = mkdtempSync(join(tmpdir(), "xsaas-setup-browser-"));
  writeFileSync(join(projectRoot, ".env"), Object.entries({
    ...Object.fromEntries(Object.entries(TARGET).map(([name, value]) => [`SETUP_${name === "adminEmail" ? "ADMIN_EMAIL" : name.toUpperCase()}`, value])),
    NEXT_PUBLIC_SITE_URL: `https://${TARGET.domain}`,
    HTTPS_PROXY: SETTINGS_VALUE,
  }).map(([name, value]) => `${name}=${value}`).join("\n") + "\n", { mode: 0o600 });
  writeFileSync(join(projectRoot, "wrangler.jsonc"), JSON.stringify({ name: TARGET.project, vars: {} }));
  const environment = { PATH: process.env.PATH };
  const getEnvironment = () => getSetupExecutionEnvironment({ projectRoot, environment });
  wizard = await startSetupWizard({
    getEnvironment,
    settings: createEnvironmentSettings({ projectRoot, environment }),
    preparation: createPreparationActions({
      getEnvironment,
      runner: { run: async ({ onOutput }) => { onOutput("Controlled preparation complete.\n"); return 0; } },
    }),
    runner: {
      stop: () => {},
      run: async ({ args, onReport }) => {
        executions.push(args);
        const apply = !args.includes("--check");
        const report: SetupReport = {
          version: 1,
          phase: apply ? "apply" : "check",
          status: apply ? "ready" : "incomplete",
          administrator: { status: "ready", code: "ready", needsPassword: false, email: TARGET.adminEmail },
          findings: apply ? [setupFinding({ code: "project.applied", kind: "automatic", status: "complete" })] : [FINDING, setupFinding({ code: "queue.metadata", kind: "automatic" })],
        };
        onReport?.(report);
        return apply ? 0 : 2;
      },
    },
  });
  browser = await chromium.launch({ headless: true });
});

afterEach(async () => {
  await context?.close();
  context = undefined;
  deepStrictEqual(pageErrors.splice(0), []);
});

afterAll(async () => {
  await browser?.close();
  if (wizard) {
    const closed = once(wizard.server, "close");
    wizard.stop();
    wizard.server.closeAllConnections();
    await closed;
  }
  if (projectRoot) {
    rmSync(projectRoot, { recursive: true, force: true });
  }
});

test("axe gate passes accessible content and rejects an unnamed button", async () => {
  context = await browser.newContext();
  const page = await context.newPage();
  await page.setContent('<!doctype html><html lang="en"><title>Gate fixture</title><main><h1>Accessible fixture</h1><button>Continue</button></main></html>');
  const accessibleScan = await scanAccessibility({ page });
  expect(accessibleScan.passes).toBeGreaterThan(0);
  expect(accessibleScan.violations).toEqual([]);
  await expect(assertAccessibility({ page, label: "accessible gate fixture" })).resolves.toMatchObject({ violations: [] });
  await page.getByRole("button").evaluate((button) => { button.textContent = ""; });
  await expect(assertAccessibility({ page, label: "deliberately inaccessible gate fixture" })).rejects.toThrow("button-name");
});

for (const locale of Object.keys(COPIES) as (keyof typeof COPIES)[]) {
  for (const viewport of VIEWPORTS) {
    test(`${locale} ${viewport.name}: target, validation, settings and nested modal`, async () => {
      const copy = COPIES[locale];
      const settings = getEnvironmentSettingsCopy(locale);
      context = await browser.newContext({ locale, viewport, colorScheme: viewport.name === "mobile" ? "dark" : "light", reducedMotion: "reduce" });
      const page = await createPage(context);
      await page.goto(wizard.url);
      // A previous test can leave a completed server job; returning preserves the target.
      const edit = page.getByRole("button", { name: copy.edit, exact: true });
      if (await edit.count()) {
        await edit.click();
      }
      const project = page.getByRole("textbox", { name: copy.project, exact: true });
      await expectBrowser(project).toHaveValue(TARGET.project);
      await assertAccessibility({ page, label: `${locale}/${viewport.name}/target` });
      await expectNoHorizontalOverflow(page);
      await project.fill("");
      await page.getByRole("button", { name: copy.check, exact: true }).click();
      await expectBrowser(project).toHaveAttribute("aria-invalid", "true");
      await expectBrowser(project).toBeFocused();
      await expectBrowser(project).toHaveAccessibleDescription(`${copy.projectHint} ${copy["invalid-input"]}`);
      await assertAccessibility({ page, label: `${locale}/${viewport.name}/validation` });
      await project.fill(TARGET.project);
      const trigger = page.getByRole("button", { name: copy.openSettings, exact: true });
      await trigger.click();
      const drawer = page.getByRole("dialog", { name: settings.title, exact: true });
      const search = drawer.getByRole("searchbox", { name: settings.search, exact: true });
      await expectBrowser(search).toBeVisible();
      await search.fill("HTTPS_PROXY");
      await drawer.getByRole("button", { name: `${settings.edit} HTTPS_PROXY`, exact: true }).click();
      const modal = page.getByRole("dialog", { name: "HTTPS_PROXY", exact: true });
      const replacement = modal.getByRole("textbox", { name: settings.replace, exact: true });
      await expectBrowser(replacement).toHaveValue("");
      await modal.getByRole("button", { name: settings.reveal, exact: true }).click();
      await expectBrowser(modal.getByRole("textbox", { name: settings.reveal, exact: true })).toHaveValue(SETTINGS_VALUE);
      await assertAccessibility({ page, label: `${locale}/${viewport.name}/nested-settings` });
      await page.keyboard.press("Escape");
      await expectBrowser(modal).toBeHidden();
      await expectBrowser(search).toBeFocused();
      await assertAccessibility({ page, label: `${locale}/${viewport.name}/settings` });
      await expectNoHorizontalOverflow(page);
      await page.keyboard.press("Escape");
      await expectBrowser(drawer).toBeHidden();
      await expectBrowser(trigger).toBeFocused();
      await expectBrowser(project).toHaveValue(TARGET.project);
    });
  }
}

test("tutorial disclosure preserves the project draft and keyboard return", async () => {
  context = await browser.newContext({ locale: "en", viewport: VIEWPORTS[0], reducedMotion: "reduce" });
  const page = await createPage(context);
  await page.goto(wizard.url);
  const project = page.getByRole("textbox", { name: en.project, exact: true });
  await project.fill("browser-draft");
  const trigger = page.getByRole("button", { name: en.localGuide, exact: true });
  await trigger.click();
  const drawer = page.getByRole("dialog", { name: en.guide, exact: true });
  await expectBrowser(drawer.getByRole("heading", { level: 1 })).toBeVisible();
  await assertAccessibility({ page, label: "tutorial/local-development" });
  await expectNoHorizontalOverflow(page);
  await page.keyboard.press("Escape");
  await expectBrowser(drawer).toBeHidden();
  await expectBrowser(trigger).toBeFocused();
  await expectBrowser(project).toHaveValue("browser-draft");
});

test("check, language switch, local save invalidation, recheck and apply", async () => {
  context = await browser.newContext({ locale: "en", viewport: VIEWPORTS[0], reducedMotion: "no-preference" });
  const page = await createPage(context);
  await page.goto(wizard.url);
  const inspectedJob = await submitWizardJob({ page, label: en.check });
  expect(inspectedJob).toMatchObject({ action: "check", target: { ...TARGET, stripe: false } });
  await expectBrowser(page.getByRole("status")).toHaveText(en["check-incomplete"]);
  await expectBrowser(page.getByText(formatSetupFinding({ finding: FINDING, locale: "en" }), { exact: true })).toBeVisible();
  await expectBrowser(page.getByLabel(en.password, { exact: true })).toHaveCount(0);
  await assertAccessibility({ page, label: "inspection/incomplete-existing-admin" });
  const beforeSwitch = executions.length;
  await page.getByRole("combobox", { name: en.language, exact: true }).press("ArrowDown");
  await page.getByRole("option", { name: "简体中文", exact: true }).click();
  await expectBrowser(page.getByRole("listbox")).toBeHidden();
  await expectBrowser(page.getByRole("status")).toHaveText(zh["check-incomplete"]);
  await expectBrowser(page.getByText(formatSetupFinding({ finding: FINDING, locale: "zh" }), { exact: true })).toBeVisible();
  expect(executions.length).toBe(beforeSwitch);
  await assertAccessibility({ page, label: "inspection/zh-language-switch" });
  await page.getByRole("button", { name: zh.openSettings, exact: true }).first().click();
  const settings = getEnvironmentSettingsCopy("zh");
  const drawer = page.getByRole("dialog", { name: settings.title, exact: true });
  await drawer.getByRole("searchbox", { name: settings.search, exact: true }).fill("HTTPS_PROXY");
  await drawer.getByRole("button", { name: `${settings.edit} HTTPS_PROXY`, exact: true }).click();
  const modal = page.getByRole("dialog", { name: "HTTPS_PROXY", exact: true });
  const replacement = modal.getByRole("textbox", { name: settings.replace, exact: true });
  await expectBrowser(replacement).toHaveValue("");
  await modal.getByRole("button", { name: settings.reveal, exact: true }).click();
  await expectBrowser(modal.getByRole("textbox", { name: settings.reveal, exact: true })).toHaveValue(SETTINGS_VALUE);
  await replacement.fill("http://127.0.0.1:7891");
  await modal.getByRole("button", { name: settings.save, exact: true }).click();
  await expectBrowser(modal).toBeHidden();
  expect(readFileSync(join(projectRoot, ".env"), "utf8")).toContain("http://127.0.0.1:7891");
  await page.keyboard.press("Escape");
  await expectBrowser(drawer).toBeHidden();
  await expectBrowser(page.getByRole("button", { name: zh.apply, exact: true })).toBeDisabled();
  await page.getByRole("button", { name: zh.edit, exact: true }).click();
  const recheckedJob = await submitWizardJob({ page, label: zh.check });
  expect(recheckedJob.id).not.toBe(inspectedJob.id);
  expect(recheckedJob).toMatchObject({ action: "check", target: inspectedJob.target });
  await expectBrowser(page.getByRole("status")).toHaveText(zh["check-incomplete"]);
  await page.getByRole("checkbox", { name: zh.confirm, exact: true }).check();
  const appliedJob = await submitWizardJob({ page, label: zh.apply });
  expect(appliedJob).toMatchObject({ action: "apply", target: inspectedJob.target });
  await expectBrowser(page.getByRole("status")).toHaveText(zh["apply-ready"]);
  await assertAccessibility({ page, label: "preparation/ready" });
  expect(executions.filter((args) => !args.includes("--check"))).toHaveLength(1);
});

test("fixed preparation command completes with accessible output and keyboard return", async () => {
  context = await browser.newContext({ locale: "en", viewport: VIEWPORTS[1], colorScheme: "dark", reducedMotion: "reduce" });
  const page = await createPage(context);
  await page.goto(wizard.url);
  const trigger = page.getByRole("button", { name: en.openCommands, exact: true });
  await trigger.click();
  const drawer = page.getByRole("dialog", { name: en.openCommands, exact: true });
  await drawer.getByRole("button", { name: preparationCopy.run, exact: true }).click();
  await expectBrowser(drawer.getByText(preparationCopy.states.succeeded, { exact: true })).toBeVisible();
  await expectBrowser(drawer.getByRole("log", { name: preparationCopy.output, exact: true })).toContainText("Controlled preparation complete.");
  await assertAccessibility({ page, label: "preparation-command/mobile-dark-complete" });
  await expectNoHorizontalOverflow(page);
  await page.keyboard.press("Escape");
  await expectBrowser(drawer).toBeHidden();
  await expectBrowser(trigger).toBeFocused();
});

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

async function submitWizardJob({ page, label }: { page: Page; label: string }): Promise<WizardJob> {
  const response = page.waitForResponse((value) => value.url().endsWith("/api/jobs") && value.request().method() === "POST");
  await page.getByRole("button", { name: label, exact: true }).click();
  const accepted = await response;
  expect(accepted.status()).toBe(202);
  const { job }: { job: WizardJob } = await accepted.json();
  await expectBrowser(page.locator(`[data-setup-job="${job.id}"]`)).toBeVisible();
  return job;
}

async function createPage(context: BrowserContext) {
  context.setDefaultTimeout(5_000);
  const page = await context.newPage();
  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });
  return page;
}
