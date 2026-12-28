import assert from "node:assert/strict";
import { resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";
import { readFile, readdir } from "node:fs/promises";
import { isAuxiliarySource } from "../../../../tools/component-sources.mjs";
import { chromium } from "playwright";

const application = resolveApplicationContext();
const catalogue = JSON.parse(await readFile(`${application.appRoot}/messages/zh/client/admin/editor.json`, "utf8"));
const t = catalogue.Client.Admin.Editor;
const target = process.argv[2] ?? new URL("../../../../../../tmp/design-system-workbench/editor/offline.html", import.meta.url).href;
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, offline: target.startsWith("file:") });
const page = await context.newPage();
const errors = [];
const externalRequests = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") {
    errors.push(message.text());
  }
});
page.on("request", (request) => {
  if (/^https?:/.test(request.url()) && !request.url().startsWith("http://127.0.0.1:")) {
    externalRequests.push(request.url());
  }
});
try {
  await page.goto(target);
  const document = page.getByRole("textbox", { name: "本地编辑内容", exact: true });
  await document.waitFor();
  const button = (name) => page.getByRole("button", { name, exact: true });
  const tab = (name) => page.getByRole("tab", { name, exact: true });
  const scene = async (id) => {
    await page.getByRole("combobox", { name: "编辑样本" }).selectOption(id);
    await button("载入样本").click();
  };

  // Drive the actual controls, then inspect the edited document rather than the manifest.
  await scene("text");
  await document.click();
  await document.press("ControlOrMeta+A");
  await button(t.bold).click();
  await document.locator("strong").waitFor();
  await button(t.undo).click();
  await document.locator("strong").waitFor({ state: "detached" });
  await button(t.redo).click();
  await document.locator("strong").waitFor();
  await button(t.highlightText).click();
  await button(t.highlightColor.replace("{color}", t.colorGreen)).click();
  await document.locator("mark").waitFor();
  await document.click();
  await button("节点背景").click();
  assert.match(await document.locator("p").getAttribute("style"), /background-color/);

  await document.press("ControlOrMeta+A");
  await button(t.link).click();
  await page.getByRole("textbox", { name: t.pasteLink }).fill("https://example.test/local-preview");
  await button(t.applyLink).click();
  await document.locator('a[href="https://example.test/local-preview"]').waitFor();
  await document.click();
  await button(t.formatHeading).click();
  await page.getByRole("menuitem", { name: t.headingLevel.replace("{level}", "2"), exact: true }).click();
  await document.locator("h2").waitFor();
  await button(t.listOptions).click();
  await page.getByRole("menuitem", { name: t.taskList, exact: true }).click();
  await document.locator('ul[data-type="taskList"]').waitFor();
  await document.getByRole("checkbox").locator("..").click();
  assert.equal(await document.getByRole("checkbox").isChecked(), true);

  await scene("table");
  await document.getByRole("cell").first().click();
  const rows = await document.getByRole("row").count();
  await button(t.tableOptions).click();
  await page.getByRole("menuitem", { name: t.insertRowBelow, exact: true }).click();
  assert.equal(await document.getByRole("row").count(), rows + 1);
  const columns = await document.getByRole("row").first().locator("th,td").count();
  await button(t.tableOptions).click();
  await page.getByRole("menuitem", { name: t.insertColumnAfter, exact: true }).click();
  assert.equal(await document.getByRole("row").first().locator("th,td").count(), columns + 1);

  await scene("alert");
  await document.getByRole("textbox", { name: t.alertTitle }).fill("本地更新标题");
  await document.getByRole("textbox", { name: t.alertBody }).fill("本地更新正文");
  await page.locator(".ant-select").filter({ has: page.getByRole("combobox", { name: t.alertVariant }) }).click();
  await page.locator(".ant-select-item-option").getByText(t.variantWarning, { exact: true }).click();
  await document.locator('[data-type="alertBlock"][data-variant="warning"]').waitFor();
  await tab("节点静态").click();
  await page.getByRole("combobox", { name: "静态内容来源" }).selectOption("current");
  assert.match(await page.locator("#editor-static").innerText(), /本地更新标题/);
  await page.getByRole("combobox", { name: "静态内容来源" }).selectOption("fixture");
  assert.equal(await page.locator("#editor-static h1").count(), 1);
  await page.locator("#editor-static [data-alert-title]").nth(4).waitFor();
  assert.equal(await page.locator("#editor-static [data-alert-title]").count(), 5);
  assert.ok(await page.locator("#editor-static .hljs-keyword").count() > 0);
  await tab("编辑").click();
  assert.equal(await document.getByRole("textbox", { name: t.alertTitle }).inputValue(), "本地更新标题");

  await scene("code");
  await document.locator("pre").click();
  await page.locator(".ant-select").filter({ has: page.getByRole("combobox", { name: t.selectLanguage }) }).click();
  await page.locator(".ant-select-item-option").getByText("JavaScript", { exact: true }).click();
  await document.locator("pre code.language-js").waitFor();

  await scene("text");
  await button("粘贴 Markdown 样本").click();
  await document.locator("h2").waitFor();
  await document.locator("blockquote").waitFor();
  await button(t.addImage).click();
  await button("插入内置图片").click();
  await document.getByRole("img", { name: "内置几何图片，本地 fixture，无上传" }).waitFor();
  await page.getByRole("checkbox", { name: "只读", exact: true }).check();
  assert.equal(await document.getAttribute("contenteditable"), "false");
  assert.equal(await button("载入样本").isDisabled(), true);
  await page.getByRole("checkbox", { name: "只读", exact: true }).uncheck();

  await tab("图标").click();
  const iconCount = await page.locator(".ds-editor-icons figure svg").count();
  const iconFiles = await readdir(new URL("../../../../../../packages/ui/src/editor/icons/", import.meta.url), { recursive: true });
  assert.equal(iconCount, iconFiles.filter((file) => file.endsWith(".tsx")).length);
  await page.getByRole("searchbox", { name: "搜索编辑器图标" }).fill("Align");
  assert.equal(await page.locator(".ds-editor-icons figure svg").count(), 4);
  await page.getByRole("searchbox", { name: "搜索编辑器图标" }).fill("");
  await tab("来源与契约").click();
  assert.match(await page.getByRole("tabpanel", { name: "来源与契约" }).innerText(), /Ocean CSS 不提供独立的 AntD seed/);

  const sourceRoot = new URL("../../../../../../packages/ui/src/editor/", import.meta.url);
  const files = (await readdir(sourceRoot, { recursive: true })).filter((file) => /\.(ts|tsx|scss)$/.test(file) && !isAuxiliarySource(file));
  const sources = await page.locator("[data-design-source]").evaluateAll((elements) => elements.flatMap((element) => element.getAttribute("data-design-source").split(/\s+/)));
  assert.deepEqual(files.filter((file) => !sources.includes(`packages/ui/src/editor/${file}`)), []);
  await tab("编辑").click();
  await scene("text");
  for (const size of [{ width: 390, height: 640 }, { width: 900, height: 500 }]) {
    await page.setViewportSize(size);
    for (const mode of ["light", "dark"]) {
      if (await page.locator(".ds-editor-module").getAttribute("data-editor-mode") !== mode) {
        await button("切换验证明暗").click();
      }
      for (const style of ["default", "ocean"]) {
        if (await page.locator("main").getAttribute("data-design-theme") !== style) {
          await button("切换验证风格").click();
        }
        await tab("编辑").click();
        await button("定位表面 token").focus();
        await page.mouse.move(0, 0);
        await page.waitForFunction(() => [...document.querySelectorAll(".ant-tooltip")].every((element) => !element.checkVisibility()), undefined, { timeout: 3000 });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("*")].map((element) => ({ tag: element.tagName, name: element.className, right: element.getBoundingClientRect().right })).filter((item) => item.right > innerWidth + 1).slice(0, 8))));
        await document.click();
        await button(t.link).click();
        await page.getByRole("textbox", { name: t.pasteLink }).waitFor();
        await page.waitForFunction(() => [...document.querySelectorAll(".ant-popover")].filter((element) => element.checkVisibility()).every((element) => {
          const bounds = element.getBoundingClientRect();
          return bounds.x >= 0 && bounds.right <= innerWidth + 1;
        }), undefined, { timeout: 3000 });
        await button(t.link).click();
        await page.getByRole("textbox", { name: t.pasteLink }).waitFor({ state: "hidden" });
      }
    }
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(externalRequests, []);
  console.log(`PASS: controls/history/links/structure/table/alert/code/paste/local-media/readonly/static/retention; ${iconCount} icons; ${files.length} canonical source files; responsive styles/modes; no runtime errors or external requests (${target.startsWith("file:") ? "offline file" : "development"}).`);
} catch (error) {
  console.error(await page.locator(".ant-tooltip").evaluateAll((elements) => elements.map((element) => ({ class: element.className, opacity: getComputedStyle(element).opacity, display: getComputedStyle(element).display, visibility: getComputedStyle(element).visibility, text: element.textContent, rect: element.getBoundingClientRect().toJSON() }))));
  throw error;
} finally {
  await browser.close();
}
