import { expect } from "playwright/test";

export async function verifyAccessibility({ page, axePath, results }) {
  const styles = page.getByRole("combobox", { name: "设计风格" });
  const navigation = page.getByRole("navigation", { name: "画布分类" });
  const accessibility = [];
  await page.addScriptTag({ path: axePath });
  // These checks evaluate canonical defaults; arbitrary edited palettes can fail.
  for (const style of ["default", "ocean"]) {
    await styles.selectOption(style);
    for (const mode of ["浅色", "深色"]) {
      await page.getByRole("button", { name: mode, exact: true }).click();
      await page.getByRole("button", { name: "恢复此主题", exact: true }).click();
      for (const moduleName of ["基础", "基础组件", "公共类", "编辑器", "资产"]) {
        await navigation.getByRole("button", { name: moduleName, exact: true }).click();
        accessibility.push(...await auditModuleStates({ page, moduleName, style, mode }));
      }
    }
  }
  await styles.selectOption("default");
  await page.getByRole("button", { name: "浅色", exact: true }).click();
  await navigation.getByRole("button", { name: "基础组件", exact: true }).click();
  await expect(page.locator('[data-component="alert"]')).toBeAttached();
  results.push({ scenario: "automated accessibility across five modules, four theme contexts and editor subviews", accessibility });
  return accessibility;
}

async function auditModuleStates({ page, moduleName, style, mode }) {
  const audits = [];
  const states = moduleName === "编辑器" ? ["编辑", "节点静态", "图标", "来源与契约"] : moduleName === "基础" ? ["颜色", "间距", "尺寸", "描边", "圆角", "字体", "动效"] : [null];
  for (const state of states) {
    await selectAuditState({ page, moduleName, state });
    await page.mouse.move(0, 0);
    await page.getByTestId("preview").evaluate((element) => {
      for (const animation of element.getAnimations({ subtree: true })) {
        if (animation.effect?.getComputedTiming().endTime === Infinity) {
          animation.pause();
        } else {
          animation.finish();
        }
      }
    });
    const audit = await page.evaluate(async () => {
      const result = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] } });
      return { passes: result.passes.length, incomplete: result.incomplete.map((item) => item.id), violations: result.violations.map((item) => ({ id: item.id, nodes: item.nodes.map((node) => ({ target: node.target, summary: node.failureSummary })) })) };
    });
    audits.push({ style, mode, module: moduleName, state, ...audit });
  }
  return audits;
}

async function selectAuditState({ page, moduleName, state }) {
  if (state && moduleName === "编辑器") {
    await page.getByRole("tab", { name: state, exact: true }).click();
  } else if (state) {
    await page.getByRole("navigation", { name: "视觉用途" }).getByRole("button", { name: new RegExp("^" + state) }).click();
  }
  if (state === "编辑") {
    await page.getByRole("combobox", { name: "编辑样本", exact: true }).selectOption("document");
    await page.getByRole("button", { name: "载入样本", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "本地编辑内容", exact: true }).locator("h1")).toBeVisible();
  }
}
