/** @aiPurpose Verify the standalone report import/interaction/request/span/export loop without building the application. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createServer } from "vite";
import { chromium } from "playwright";
import { expect } from "playwright/test";
import { buildScenarioReport, summarizeScenarioRequests } from "../../scenario-report.ts";
import { viewerInputs } from "../inputs.mjs";

const owner = new URL("../", import.meta.url);
const m = JSON.parse(await readFile(new URL("messages/en.json", owner), "utf8"));
const fixturePath = process.argv[3] ?? fileURLToPath(new URL("../example-scenario-rich-report.json", owner));
const report = JSON.parse(await readFile(fixturePath, "utf8"));
const targetArgument = process.argv[2];
const suppliedTarget = targetArgument ? (/^(?:https?|file):/.test(targetArgument) ? targetArgument : pathToFileURL(resolve(targetArgument)).href) : null;
const exact = report.requests.find((request) => request.link.status === "exact" && request.interactionId !== null);
const invocation = report.invocations.find((candidate) => candidate.id === exact?.link.invocationIds[0]);
const nativeSpan = invocation?.spans.find((span) => span.resource === "d1") ?? invocation?.spans[0];
assert.ok(exact && invocation && nativeSpan, "The selected sanitized fixture must include an exact-linked interaction and native spans.");
const step = report.interactions.find((interaction) => interaction.id === exact.interactionId);
assert.ok(step, "Exact-linked request belongs to a recorded interaction.");
const server = suppliedTarget ? null : await createServer({ configFile: viewerInputs().configFile });
let browser;
try {
  if (server) {
    await server.listen();
  }
  const target = suppliedTarget ?? server.resolvedUrls.local[0];
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  page.setDefaultTimeout(10_000);
  const errors = [];
  const external = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== new URL(target).origin) {
      external.push(request.url());
    }
  });
  await page.goto(target, { waitUntil: "domcontentloaded", timeout: 45_000 });
  await expect(page.getByRole("heading", { name: m.empty, exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: m.download, exact: true })).toBeDisabled();
  const require = createRequire(import.meta.resolve("@storybook/addon-a11y"));
  await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  await accessibility({ page, state: "empty" });

  await page.getByLabel(m.import, { exact: true }).setInputFiles(fixturePath);
  const navigation = page.getByRole("navigation", { name: m.interactions, exact: true });
  const stepButton = navigation.getByRole("button").filter({ has: page.getByText(step.id, { exact: true }) });
  await stepButton.focus();
  await page.keyboard.press("Enter");
  await expect(stepButton).toHaveAttribute("aria-pressed", "true");
  const requestTable = page.getByRole("region", { name: m.requests, exact: true }).getByRole("table");
  await expect(requestTable.getByRole("row")).toHaveCount(report.requests.filter((request) => request.interactionId === step.id).length + 1);
  const requestButton = requestTable.getByRole("button").filter({ has: page.getByText(exact.id, { exact: true }) });
  await requestButton.focus();
  await page.keyboard.press("Enter");
  await expect(requestButton).toHaveAttribute("aria-pressed", "true");
  const spanTable = page.getByRole("region", { name: m.spans, exact: true }).getByRole("table");
  const spanButton = spanTable.getByRole("button").filter({ has: page.getByText(nativeSpan.id, { exact: true }) });
  await spanButton.focus();
  await page.keyboard.press("Enter");
  await expect(spanButton).toHaveAttribute("aria-pressed", "true");
  const spanDetails = page.getByRole("region", { name: `${m.spanDetails} · ${nativeSpan.name}`, exact: true });
  await expect(spanDetails).toContainText(nativeSpan.id);
  await expect(spanDetails).toContainText(m.batchStatements);
  assert.ok(await spanButton.evaluate((node) => getComputedStyle(node).outlineStyle !== "none"), "keyboard selection retains visible focus");
  await page.getByLabel(m.searchSpans, { exact: true }).fill("no-such-native-span");
  await expect(page.getByText(m.noSpanMatches, { exact: true })).toBeVisible();
  await page.getByLabel(m.searchSpans, { exact: true }).fill("");
  await spanButton.click();
  await accessibility({ page, state: "selected native span, light" });

  await page.getByText(`${m.coverage} · ${report.coverage.status} / ${report.audit.status}`, { exact: true }).click();
  for (const limitation of report.coverage.limitations) {
    await expect(page.getByText(limitation, { exact: true })).toBeVisible();
  }
  await page.getByRole("combobox", { name: m.theme, exact: true }).selectOption("dark");
  await accessibility({ page, state: "coverage and native evidence, dark" });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("button", { name: m.download, exact: true })).toBeVisible();
  await accessibility({ page, state: "narrow dark" });
  await assertNoDocumentOverflow({ page, width: 390 });
  await page.setViewportSize({ width: 320, height: 740 });
  await assertNoDocumentOverflow({ page, width: 320 });

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: m.download, exact: true }).click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  assert.ok(stream, "JSON export is readable");
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(chunk);
  }
  const exported = Buffer.concat(chunks);
  assert.deepEqual(JSON.parse(exported.toString("utf8")), report, "human selection exports the same full report for Agents");
  await page.getByLabel(m.import, { exact: true }).setInputFiles({ name: "roundtrip.json", mimeType: "application/json", buffer: exported });
  await expect(navigation.getByRole("button", { name: m.allRequests, exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel(m.searchRequests, { exact: true }).fill("no-such-request");
  await expect(page.getByText(m.noMatches, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: m.resetFilters, exact: true }).click();
  await expect(requestTable.getByRole("row")).toHaveCount(report.requests.length + 1);

  const missing = report.requests.find((request) => request.link.status === "missing" || request.link.status === "unavailable");
  if (missing) {
    await requestTable.getByRole("button").filter({ has: page.getByText(missing.id, { exact: true }) }).click();
    await expect(page.getByText(m.noNative, { exact: true })).toBeVisible();
  }
  await page.getByLabel(m.import, { exact: true }).setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from("{") });
  await expect(page.getByRole("alert")).toHaveText(m.invalid);
  await expect(requestTable.getByRole("row")).toHaveCount(report.requests.length + 1);
  await page.getByLabel(m.import, { exact: true }).setInputFiles({ name: "private.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ ...report, rawHeaders: "must-not-import" })) });
  await expect(page.getByRole("alert")).toHaveText(m.invalid);
  await page.getByLabel(m.import, { exact: true }).setInputFiles({ name: "large.json", mimeType: "application/json", buffer: Buffer.alloc(8 * 1024 * 1024 + 1) });
  await expect(page.getByRole("alert")).toHaveText(m.tooLarge);
  const completeReport = await completeFixture();
  assert.equal(completeReport.coverage.status, "pass", "canonical builder establishes complete synthetic evidence");
  await page.getByLabel(m.import, { exact: true }).setInputFiles({ name: "complete.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(completeReport)) });
  const runOverview = page.getByRole("region", { name: m.run, exact: true });
  await expect(runOverview).toContainText("pass");
  const resources = page.getByRole("region", { name: m.resources, exact: true }).getByRole("table");
  await expect(resources.getByRole("cell").nth(1)).toHaveText(String(completeReport.summary.d1Calls));
  await expect(resources.getByRole("cell").nth(4)).toHaveText("0");
  await page.getByText(`${m.coverage} · pass / pass`, { exact: true }).click();
  await expect(page.getByRole("region", { name: m.declaredBudgets, exact: true })).toContainText(completeReport.policies[0].populationLabel);
  const legacy = structuredClone(completeReport);
  delete legacy.policies;
  delete legacy.run.capturedAtMs;
  delete legacy.run.environment;
  delete legacy.run.release;
  await page.getByLabel(m.import, { exact: true }).setInputFiles({ name: "legacy.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(legacy)) });
  await expect(runOverview).toContainText(m.unknown);
  await page.getByText(`${m.coverage} · pass / pass`, { exact: true }).click();
  await expect(page.getByText(m.policyUnavailable, { exact: true })).toBeVisible();
  const ambiguous = structuredClone(completeReport);
  ambiguous.requests[0].interactionId = null;
  ambiguous.requests[0].link.status = "ambiguous";
  ambiguous.requests[0].link.reason = "multiple_native_matches";
  ambiguous.summary = summarizeScenarioRequests({ report: ambiguous, requests: ambiguous.requests });
  ambiguous.coverage.status = "insufficient";
  ambiguous.coverage.reasons = ["native_evidence_missing_or_ambiguous"];
  await page.getByLabel(m.import, { exact: true }).setInputFiles({ name: "ambiguous.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(ambiguous)) });
  await navigation.getByRole("button", { name: m.unassigned, exact: true }).click();
  await expect(page.getByText(m.ambiguousNative, { exact: true })).toBeVisible();
  await expect(resources.getByRole("cell").nth(1)).toHaveText(m.unknown);
  await accessibility({ page, state: "ambiguous candidate outside interactions" });
  await page.getByRole("button", { name: m.clear, exact: true }).click();
  await expect(page.getByRole("heading", { name: m.empty, exact: true })).toBeVisible();
  await page.getByRole("button", { name: m.sample, exact: true }).click();
  await expect(page.getByText(m.sampleLabel, { exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: m.language, exact: true }).selectOption("zh");
  await expect(page.getByRole("heading", { name: "场景诊断报告", exact: true })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await accessibility({ page, state: "Chinese sample" });
  assert.deepEqual(errors, [], "no browser runtime errors");
  assert.deepEqual(external, [], "no external requests or report uploads");
  console.log("Scenario viewer fixture passed: import → interaction → request → native span → identical JSON; empty/partial/complete/legacy/ambiguous/unassigned states; policy budgets; zero vs unknown; malformed/private/oversize rejection; filters; keyboard focus; light/dark/narrow/Chinese accessibility; no external requests.");
} finally {
  await browser?.close();
  await server?.close();
}

async function accessibility({ page, state }) {
  const violations = await page.evaluate(async () => {
    const result = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
    return result.violations.map((violation) => ({ id: violation.id, nodes: violation.nodes.map((node) => ({ html: node.html, targets: node.target })) }));
  });
  assert.deepEqual(violations, [], `accessibility: ${state}`);
}

async function assertNoDocumentOverflow({ page, width }) {
  const geometry = await page.evaluate(() => ({
    viewport: innerWidth,
    document: document.documentElement.scrollWidth,
    overflowing: Array.from(document.querySelectorAll("#root div, #root section, #root details, #root label")).filter((node) => node.getBoundingClientRect().right > innerWidth).slice(0, 12).map((node) => ({ tag: node.tagName, class: node.className, width: node.getBoundingClientRect().width, parent: node.parentElement?.className })),
  }));
  assert.ok(geometry.document <= geometry.viewport, `${width}px document overflow: ${JSON.stringify(geometry)}`);
}

async function completeFixture() {
  const [browserInput, capture, policy] = await Promise.all(["example-browser.json", "example-capture.json", "example-policy.json"].map(async (filename) => JSON.parse(await readFile(new URL(`../scenario/${filename}`, owner), "utf8"))));
  const scenarioId = policy.auditContract.scenarios[0].id;
  const route = policy.routes.find((candidate) => candidate.auditScenarioId === scenarioId);
  assert.ok(route, "complete fixture has a declared scenario route");
  browserInput.requests = browserInput.requests.filter((request) => request.pathname === route.pathname);
  browserInput.interactions = browserInput.interactions.filter((step) => browserInput.requests.some((request) => request.interactionId === step.id));
  policy.auditContract.scenarios = policy.auditContract.scenarios.filter((scenario) => scenario.id === scenarioId);
  return buildScenarioReport({ browser: browserInput, capture, policy });
}
