import { resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";
import { verifyVisuals } from "./browser/visuals.mjs";
import { verifyAccessibility } from "./browser/accessibility.mjs";
import { verifyThemes } from "./browser/themes.mjs";
import { verifyModules } from "./browser/modules.mjs";
import { releaseHtml } from "./release-paths.mjs";
import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { expect } from "playwright/test";

const detached = process.argv[2] ? null : await mkdtemp(join(tmpdir(), "design-system-workbench-"));
const target = process.argv[2] ?? pathToFileURL(join(detached, "design-system.html")).href;
const offline = new URL(target).protocol === "file:";
const evidence = pathToFileURL(`${resolveApplicationContext().cacheRoot}/design-system-workbench/`);
const require = createRequire(import.meta.resolve("@storybook/addon-a11y"));
const axePath = require.resolve("axe-core/axe.min.js");
const results = [];
const errors = [];
const requests = [];
await mkdir(evidence, { recursive: true });
let browser;
let page;

try {
  if (detached) {
    await copyFile(releaseHtml, new URL(target));
  }
  browser = await chromium.launch();
  page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (["http:", "https:"].includes(new URL(request.url()).protocol)) {
      requests.push(request.url());
    }
  });
  await page.goto(target, { waitUntil: "domcontentloaded", timeout: 60000 });
  await expect(page.getByRole("heading", { name: "设计系统", exact: true })).toBeVisible({ timeout: 30000 });
  await verifyVisuals({ page, results });
  await verifyModules({ page, results });
  await page.locator(".workbench-token-disclosure > summary").click();
  const primary = page.locator('[data-component="button"]').getByRole("button", { name: "default", exact: true });
  const editor = page.getByRole("textbox", { name: "CSS 值" });
  const shell = page.locator(".workbench-header");
  const baseline = await shell.evaluate((element) => getComputedStyle(element).backgroundColor);
  const tokenCount = await page.locator(".workbench-token").count();
  assert.ok(tokenCount > 0, "canonical tokens are discovered");

  // Search and categories must recover to the complete discovered catalogue.
  const search = page.getByRole("searchbox", { name: "搜索 token" });
  await search.fill("--primary");
  await expect(page.locator(".workbench-token")).toHaveCount(4);
  await page.locator('[data-token="--primary"]').click();
  await search.fill("not-a-token");
  await expect(page.getByText("没有匹配的 token")).toBeVisible();
  await search.clear();
  await page.getByRole("combobox", { name: "Token 分类" }).selectOption("边界与焦点");
  await expect(page.locator(".workbench-token")).toHaveCount(3);
  await page.getByRole("combobox", { name: "Token 分类" }).selectOption("全部");
  await expect(page.locator(".workbench-token")).toHaveCount(tokenCount);
  results.push({ scenario: "token discovery/search/categories", tokenCount });

  // Edits affect specimens while the tool and the other mode retain their values.
  await editor.fill("#1e40af");
  await expect(primary).toHaveCSS("background-color", "rgb(30, 64, 175)");
  assert.equal(await shell.evaluate((element) => getComputedStyle(element).backgroundColor), baseline);
  await page.getByRole("button", { name: "深色", exact: true }).click();
  await expect(editor).not.toHaveValue("#1e40af");
  await editor.fill("#93c5fd");
  await expect(primary).toHaveCSS("background-color", "rgb(147, 197, 253)");
  await page.getByRole("button", { name: "浅色", exact: true }).click();
  await expect(editor).toHaveValue("#1e40af");
  results.push({ scenario: "live component update and light/dark isolation" });

  // Invalid edits retain the last valid render and cannot become export files.
  await editor.fill("not-a-css-color");
  await expect(editor).toHaveAttribute("aria-invalid", "true");
  await expect(primary).toHaveCSS("background-color", "rgb(30, 64, 175)");
  await page.getByRole("button", { name: /^草稿/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "下载 JSON" })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "下载 CSS 覆盖" })).toBeDisabled();
  await dialog.getByRole("button", { name: "关闭草稿" }).click();
  await editor.fill("#1e40af");
  results.push({ scenario: "invalid edit preserves canvas and blocks export" });

  // Read actual downloads independently, then replay after clearing the canvas.
  await page.getByRole("button", { name: /^草稿/ }).click();
  await dialog.getByRole("textbox", { name: "风格名称" }).fill("workbench-trial");
  const jsonDownload = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "下载 JSON" }).click();
  const downloaded = await jsonDownload;
  assert.equal(downloaded.suggestedFilename(), "workbench-trial.theme.json");
  const draftPath = new URL(offline ? "offline.theme.json" : "live.theme.json", evidence);
  await downloaded.saveAs(fileURLToPath(draftPath));
  const draft = JSON.parse(await readFile(draftPath, "utf8"));
  assert.deepEqual(draft.overrides, { default: { light: { "--primary": "#1e40af" }, dark: { "--primary": "#93c5fd" } }, ocean: { light: {}, dark: {} } });
  assert.equal(draft.schemaVersion, 2);
  const cssDownload = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "下载 CSS 覆盖" }).click();
  const cssFile = await cssDownload;
  const cssPath = new URL(offline ? "offline.theme.css" : "live.theme.css", evidence);
  await cssFile.saveAs(fileURLToPath(cssPath));
  const css = await readFile(cssPath, "utf8");
  assert.ok(css.includes('data-design-theme="default"') && css.includes(".dark") && css.includes("--primary: #1e40af;") && css.includes("--primary: #93c5fd;"));
  await dialog.getByRole("button", { name: "关闭草稿" }).click();
  await page.getByRole("button", { name: "恢复此主题" }).click();
  await expect(editor).not.toHaveValue("#1e40af");
  await page.getByRole("button", { name: /^草稿/ }).click();
  const upload = dialog.getByLabel("导入草稿文件");
  await upload.setInputFiles(fileURLToPath(draftPath));
  await expect(page.locator(".workbench-status")).toHaveText("草稿已导入");
  await dialog.getByRole("button", { name: "关闭草稿" }).click();
  await expect(editor).toHaveValue("#1e40af");
  await page.getByRole("button", { name: "深色", exact: true }).click();
  await expect(editor).toHaveValue("#93c5fd");
  await page.getByRole("button", { name: /^草稿/ }).click();
  await upload.setInputFiles({ name: "invalid.theme.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ ...draft, overrides: { ...draft.overrides, default: { light: { "--unknown": "#ffffff" }, dark: {} } } })) });
  await expect(page.locator(".workbench-status")).toContainText("不是有效的受管 token");
  await dialog.getByRole("button", { name: "关闭草稿" }).click();
  await expect(editor).toHaveValue("#93c5fd");
  results.push({ scenario: "JSON/CSS downloads, import roundtrip, atomic invalid-import rejection" });
  await verifyThemes({ page, results });
  await page.getByRole("button", { name: "深色", exact: true }).click();

  // Resource inspection must reflect canonical bindings, including absence and declared inheritance.
  const views = page.getByRole("navigation", { name: "画布分类" });
  await views.getByRole("button", { name: "资产", exact: true }).click();
  const assetSearch = page.getByRole("searchbox", { name: "搜索资产" });
  const assetCategory = page.getByRole("combobox", { name: "资产分类" });
  const assetKind = page.getByRole("combobox", { name: "资产类型" });
  const assetStyle = page.getByRole("combobox", { name: "资产风格" });
  const assetDetails = page.getByRole("region", { name: "资产详情" });
  const assetCount = await page.locator(".asset-tile").count();
  assert.ok(assetCount > 0, "real semantic bindings are discoverable");
  await assetCategory.selectOption("品牌");
  await page.getByRole("button", { name: "brand.mark", exact: true }).click();
  await expect(assetDetails.getByTestId("asset-mode-light").locator("[data-asset-source]")).toHaveAttribute("data-asset-source", "brand.mark");
  await expect(assetDetails.getByTestId("asset-mode-dark").locator("[data-asset-source]")).toHaveAttribute("data-asset-source", "brand.mark");
  await assetStyle.fill("unregistered-style");
  await expect(assetDetails.locator("[data-asset-missing]")).toHaveCount(2);
  await assetCategory.selectOption("all");
  await assetSearch.fill("icon.action.add");
  await page.getByRole("button", { name: "icon.action.add", exact: true }).click();
  await expect(assetDetails.getByText("default/common · 显式回退")).toHaveCount(2);
  await expect(assetDetails).toContainText("lucide-react/Plus");
  await expect(assetDetails).toContainText("ISC");
  await expect(assetDetails).toContainText("AddIcon");
  // Both comparison canvases consume the appropriate mode's draft, not the outer mode's CSS.
  await search.fill("--foreground");
  await page.locator('[data-token="--foreground"]').click();
  await editor.fill("#cbd5e1");
  await expect(assetDetails.getByTestId("asset-mode-dark").locator("svg")).toHaveCSS("color", "rgb(203, 213, 225)");
  await page.getByRole("button", { name: "浅色", exact: true }).click();
  await editor.fill("#334155");
  await expect(assetDetails.getByTestId("asset-mode-light").locator("svg")).toHaveCSS("color", "rgb(51, 65, 85)");
  await expect(assetDetails.getByTestId("asset-mode-dark").locator("svg")).toHaveCSS("color", "rgb(203, 213, 225)");
  await views.getByRole("button", { name: "基础", exact: true }).click();
  await views.getByRole("button", { name: "资产", exact: true }).click();
  await expect(assetSearch).toHaveValue("icon.action.add");
  await expect(assetDetails.getByRole("heading", { name: "icon.action.add", exact: true })).toBeVisible();
  await assetSearch.clear();
  await assetKind.selectOption("image");
  await expect(page.locator(".asset-tile")).toHaveCount(0);
  await expect(page.getByText("没有匹配的资产。")).toBeVisible();
  await assetKind.selectOption("all");
  await assetStyle.fill("default");
  await expect(page.locator(".asset-tile")).toHaveCount(assetCount);
  await page.locator(".asset-tile").last().click();
  await expect(assetDetails.getByRole("heading", { name: "decoration.headline-accent", exact: true })).toBeInViewport();
  await page.getByText("CSS 资源 · checklist mask", { exact: true }).click();
  assert.notEqual(await page.locator(".asset-task-check").evaluate((element) => getComputedStyle(element).maskImage), "none");
  await page.getByText("CSS 资源 · checklist mask", { exact: true }).click();
  await search.clear();
  results.push({ scenario: "asset discovery, source/license, missing brand variant, explicit fallback, draft colors, persistent selection and CSS mask", assetCount });

  const accessibility = await verifyAccessibility({ page, axePath, results });

  // The directory should grow with the window; its last entry remains reachable without moving the canvas.
  const directoryGeometry = [];
  for (const height of [600, 900, 1200]) {
    await page.setViewportSize({ width: 1440, height });
    const list = page.locator(".workbench-token-list");
    const bounds = await list.evaluate((element) => ({ height: element.clientHeight, bottom: element.getBoundingClientRect().bottom, scrollHeight: element.scrollHeight }));
    assert.ok(bounds.height > 0 && bounds.bottom <= height, "directory stays inside the viewport");
    const canvasBefore = await page.locator(".workbench-main").evaluate((element) => element.scrollTop);
    await page.locator(".workbench-token").last().click();
    await expect(page.locator(".workbench-token").last()).toHaveAttribute("aria-pressed", "true");
    assert.equal(await page.locator(".workbench-main").evaluate((element) => element.scrollTop), canvasBefore, "directory scrolling does not move the canvas");
    const documentHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    assert.ok(documentHeight <= height, "desktop workspace has no accidental document scroll");
    directoryGeometry.push({ viewportHeight: height, ...bounds, documentHeight });
  }
  assert.ok(directoryGeometry[2].height > directoryGeometry[0].height, "directory uses additional available height");
  await search.fill("--primary");
  await page.locator('[data-token="--primary"]').click();
  await search.clear();
  results.push({ scenario: "adaptive directory height and independent last-item scrolling", directoryGeometry });

  // Check actual editing and modal actions as well as document geometry on mobile.
  const geometry = [];
  for (const width of [390, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole("button", { name: /^草稿/ })).toBeVisible();
    const documentSize = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, width: document.documentElement.scrollWidth }));
    assert.ok(documentSize.width <= documentSize.viewport, "no document overflow at " + width);
    if (width === 390) {
      await page.locator(".workbench-inspector-disclosure > summary").click();
    }
    await editor.fill("#93c5fd");
    await expect(primary).toHaveCSS("background-color", "rgb(147, 197, 253)");
    await page.getByRole("button", { name: /^草稿/ }).click();
    await expect(dialog.getByRole("button", { name: "下载 JSON" })).toBeVisible();
    const modalOverflow = await dialog.evaluate((element) => element.scrollWidth > element.clientWidth);
    assert.equal(modalOverflow, false, "no modal overflow at " + width);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    geometry.push({ width, documentSize, modalOverflow });
  }
  results.push({ scenario: "responsive editing and native dialog keyboard dismissal", geometry });
  assert.deepEqual(errors, [], "no browser runtime errors");
  if (offline) {
    assert.deepEqual(requests, [], "offline export makes no network requests");
  }
  const reportPath = new URL(offline ? "offline-report.json" : "live-report.json", evidence);
  await writeFile(reportPath, JSON.stringify({ target, results, errors, networkRequests: requests.length }, null, 2) + "\n");
  console.log(JSON.stringify({ report: fileURLToPath(reportPath), scenarios: results, errors, networkRequests: requests.length }));
  assert.deepEqual(accessibility.flatMap((item) => item.violations), [], "automated WCAG checks at canonical defaults");
} catch (error) {
  const state = page && !page.isClosed() ? await page.evaluate(() => ({ title: document.title, url: location.href, text: document.body.innerText.slice(0, 5000) })).catch(() => null) : null;
  const failurePath = new URL(offline ? "offline-failure.json" : "live-failure.json", evidence);
  await writeFile(failurePath, JSON.stringify({ target, error: String(error), results, errors, state, networkRequests: requests.length }, null, 2) + "\n");
  throw error;
} finally {
  await browser?.close();
  if (detached) {
    await rm(detached, { recursive: true, force: true });
  }
}
