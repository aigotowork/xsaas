import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { expect } from "playwright/test";
import { discoverComponentSources, isAuxiliarySource } from "../component-sources.mjs";

export async function verifyModules({ page, results }) {
  const navigation = page.getByRole("navigation", { name: "画布分类" });
  const overview = page.locator(".workbench-overview");
  await navigation.getByRole("button", { name: "总览", exact: true }).click();
  await expect(overview).toBeVisible();
  await expect(page.locator(".workbench-module-link")).toHaveCount(5);
  await page.getByRole("button", { name: "进入基础组件", exact: true }).click();
  await expect(overview).toHaveCount(0);

  // Independent disk discovery prevents a hand-maintained list hiding missing components.
  const expectedComponents = await discoverComponentSources();
  await expect(page.locator(".cw-sample")).toHaveCount(expectedComponents.length);
  const renderedComponents = await page.locator(".cw-sample[data-design-source]").evaluateAll((elements) => elements.map((element) => element.dataset.designSource));
  assert.deepEqual([...new Set(renderedComponents)].sort(), expectedComponents.sort(), "every canonical component has a real mounted specimen");
  const action = page.locator('[data-component="button"]');
  await action.getByRole("button", { name: "default", exact: true }).click();
  await expect(action.getByRole("status")).toHaveText("已操作 1 次");
  const componentSearch = page.getByRole("textbox", { name: "搜索组件", exact: true });
  await componentSearch.fill("dialog");
  await expect(page.locator('.cw-sample:not([hidden])')).toHaveCount(2);
  await componentSearch.clear();
  const nativeTabs = page.locator('[data-component="antd-tabs"]');
  const tablist = nativeTabs.getByRole("tablist", { name: "原生标签样本" });
  // rc-tabs includes its live position announcement in the focused tab's accessible name.
  const previewTab = tablist.getByRole("tab", { name: /^(?:Tab \d+ of \d+\s*)?预览$/ });
  const sourceTab = tablist.getByRole("tab", { name: /^(?:Tab \d+ of \d+\s*)?来源$/ });
  await previewTab.focus();
  await previewTab.press("ArrowRight");
  await expect(sourceTab).toBeFocused();
  await expect(previewTab).toHaveAttribute("aria-selected", "true");
  await sourceTab.press("Enter");
  await expect(sourceTab).toHaveAttribute("aria-selected", "true");
  await expect(nativeTabs.getByRole("tabpanel", { name: /^(?:Tab \d+ of \d+\s*)?来源$/ })).toContainText("navigation/antd-tabs.tsx");
  await expect(tablist.getByRole("tab", { name: "未启用", exact: true })).toHaveAttribute("aria-disabled", "true");
  await expect(tablist.locator("button[aria-haspopup='listbox']")).toHaveCount(0);
  await page.locator('[data-component="dialog"]').getByRole("button", { name: "编辑样本名称" }).click();
  const dialog = page.getByRole("dialog", { name: "编辑样本", exact: true });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("textbox", { name: "样本名称" }).fill("本地组件草稿");
  await dialog.getByRole("button", { name: "保存名称" }).click();
  await expect(page.locator('[data-component="dialog"]')).toContainText("已保存：本地组件草稿");
  await navigation.getByRole("button", { name: "资产", exact: true }).click();
  await navigation.getByRole("button", { name: "基础组件", exact: true }).click();
  await expect(action.getByRole("status")).toHaveText("已操作 1 次");
  await expect(sourceTab).toHaveAttribute("aria-selected", "true");
  results.push({ scenario: "collapsible overview, full component source coverage, filtering, real dialog and persistent state", components: expectedComponents.length });

  await navigation.getByRole("button", { name: "公共类", exact: true }).click();
  const recipeIds = await page.locator("[data-recipe]").evaluateAll((elements) => elements.map((element) => element.dataset.recipe));
  for (const name of ["bg-grid", "text-balance", "admin-console-header", "scroll-fade-x", "scroll-fade-y", "scroll-fade-none"]) {
    assert.ok(recipeIds.includes(name), "real recipe specimen " + name);
  }
  const variant = page.getByRole("combobox", { name: "后台页面变体" });
  for (const name of ["admin-page-detail", "admin-page-editor", "admin-page-workbench"]) {
    await variant.selectOption(name);
    await expect(page.locator('.recipes-module [data-recipe="' + name + '"]')).toBeVisible();
  }
  await page.getByRole("button", { name: "打开导航样本", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "后台导航", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "返回样本", exact: true }).click();
  const scroll = page.locator('[data-recipe="scroll-fade-y"]');
  await scroll.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  await expect(scroll.locator("..").getByRole("status")).toHaveText("终点");
  results.push({ scenario: "public CSS variants, real admin drawer and actual scroll boundary", recipeSpecimens: recipeIds.length });

  await navigation.getByRole("button", { name: "编辑器", exact: true }).click();
  const editable = page.getByRole("textbox", { name: "本地编辑内容", exact: true });
  await expect(editable).toBeVisible();
  await page.getByRole("combobox", { name: "编辑样本" }).selectOption("text");
  await page.getByRole("button", { name: "载入样本", exact: true }).click();
  await editable.fill("完整接入的本地文档");
  await expect(editable).toContainText("完整接入的本地文档");
  await page.getByRole("button", { name: "粘贴 Markdown 样本", exact: true }).click();
  await expect(editable.locator("h2")).toContainText("Markdown");
  await page.getByRole("checkbox", { name: "只读", exact: true }).check();
  await expect(editable).toHaveAttribute("contenteditable", "false");
  await page.getByRole("checkbox", { name: "只读", exact: true }).uncheck();
  await page.getByRole("tab", { name: "节点静态", exact: true }).click();
  await expect(page.locator("#editor-static .hljs-keyword").first()).toBeVisible();
  await page.getByRole("tab", { name: "图标", exact: true }).click();
  const iconCount = await page.locator(".ds-editor-icons figure").count();
  assert.ok(iconCount > 0, "real canonical editor icons are rendered");
  await page.getByRole("tab", { name: "来源与契约", exact: true }).click();
  const editorRoot = new URL("../../../../packages/ui/src/editor/", import.meta.url);
  const expectedEditor = (await readdir(editorRoot, { recursive: true })).filter((path) => /\.tsx?$/.test(path) && !/(^|\/)index\.tsx?$/.test(path) && !isAuxiliarySource(path)).map((path) => "packages/ui/src/editor/" + path);
  const renderedEditor = await page.locator(".ds-editor-module [data-design-source]").evaluateAll((elements) => elements.flatMap((element) => element.dataset.designSource.split(/\s+/)));
  const missing = expectedEditor.filter((source) => !renderedEditor.includes(source));
  assert.deepEqual(missing, [], "editor source modules are connected to real specimens or explicit utility contracts");
  results.push({ scenario: "real TipTap editing, Markdown paste, read-only, canonical static code, icons and source coverage", editorSources: expectedEditor.length, icons: iconCount });
  await navigation.getByRole("button", { name: "基础组件", exact: true }).click();
}
