import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { chromium } from "playwright";

const require = createRequire(import.meta.resolve("@storybook/addon-a11y"));
const browser = await chromium.launch();
const page = await browser.newPage({ offline: true });
const target = new URL("../../../../../../tmp/design-system-workbench/editor/offline.html", import.meta.url).href;
const failures = [];
page.on("pageerror", (error) => failures.push(error.message));
try {
  await page.goto(target);
  await page.getByRole("textbox", { name: "本地编辑内容", exact: true }).waitFor();
  await page.getByRole("tab", { name: "节点静态", exact: true }).click();
  await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  const results = [];
  for (const mode of ["light", "dark"]) {
    if (await page.locator(".ds-editor-module").getAttribute("data-editor-mode") !== mode) {
      await page.getByRole("button", { name: "切换验证明暗" }).click();
    }
    for (const style of ["default", "ocean"]) {
      if (await page.locator("main").getAttribute("data-design-theme") !== style) {
        await page.getByRole("button", { name: "切换验证风格" }).click();
      }
      await page.locator(".ds-editor-module").evaluate(async (element) => {
        const animations = element.getAnimations({ subtree: true });
        for (const animation of animations) {
          if (animation.effect?.getComputedTiming().endTime !== Infinity) {
            animation.finish();
          }
        }
        await Promise.all(animations.map((animation) => animation.finished.catch(() => {})));
      });
      const checks = await page.evaluate(async () => {
        const surface = document.querySelector("#editor-static");
        const paragraph = [...surface.querySelectorAll("p")].find((element) => element.style.backgroundColor);
        const audit = await window.axe.run(surface, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] } });
        const contrastAudit = await window.axe.run(paragraph, { runOnly: { type: "rule", values: ["color-contrast"] } });
        return {
          checkboxNames: [...surface.querySelectorAll('input[type="checkbox"]')].map((element) => element.getAttribute("aria-label")),
          checkedStates: [...surface.querySelectorAll('input[type="checkbox"]')].map((element) => element.checked),
          inlineBackground: paragraph.style.backgroundColor,
          foreground: getComputedStyle(paragraph).color,
          background: getComputedStyle(paragraph).backgroundColor,
          violations: [...audit.violations, ...contrastAudit.violations].map((violation) => ({ id: violation.id, nodes: violation.nodes.map((node) => node.failureSummary) })),
          incomplete: audit.incomplete.map((item) => item.id),
          contrastPasses: contrastAudit.passes.filter((item) => item.id === "color-contrast").length,
        };
      });
      assert.deepEqual(checks.checkedStates, [false, true]);
      assert.equal(checks.checkboxNames.length, 2);
      assert.ok(checks.checkboxNames.every((name) => name?.trim()));
      assert.equal(checks.inlineBackground, "var(--background)");
      assert.deepEqual(checks.violations, []);
      assert.equal(checks.contrastPasses, 1);
      await page.getByRole("tab", { name: "编辑", exact: true }).click();
      const editing = await page.evaluate(async () => {
        const audit = await window.axe.run(document.querySelector(".ds-editor-document-scroll"), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] } });
        return { violations: audit.violations.map((item) => ({ id: item.id, nodes: item.nodes.map((node) => node.failureSummary) })), incomplete: audit.incomplete.map((item) => item.id) };
      });
      assert.deepEqual(editing.violations, []);
      await page.getByRole("tab", { name: "节点静态", exact: true }).click();
      results.push({ mode, style, ...checks, editing });
    }
  }
  assert.deepEqual(failures, []);
  console.log(JSON.stringify({ target, results }, null, 2));
} finally {
  await browser.close();
}
