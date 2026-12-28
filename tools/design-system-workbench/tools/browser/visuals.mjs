import assert from "node:assert/strict";
import { expect } from "playwright/test";

export async function verifyVisuals({ page, results }) {
  const navigation = page.getByRole("navigation", { name: "画布分类" });
  const groups = page.getByRole("navigation", { name: "视觉用途" });
  const inspector = page.getByRole("region", { name: "当前 token" });
  const editor = inspector.getByRole("textbox", { name: "CSS 值", exact: true });
  const canvas = page.getByTestId("preview");
  await navigation.getByRole("button", { name: "基础", exact: true }).click();
  await expect(page.locator(".workbench-overview")).toHaveCount(0);
  const width = await page.locator(".workbench-main").evaluate((element) => element.clientWidth);
  assert.ok(width >= 1000, "canvas receives the space reclaimed from the duplicate navigation column");

  // The semantic padding alias resolves before editing; selecting a unit does not detach it.
  await groups.getByRole("button", { name: /^间距/ }).click();
  await canvas.getByRole("button", { name: "编辑 --surface-padding", exact: true }).click();
  await expect(inspector.getByRole("spinbutton", { name: "长度数值", exact: true })).toHaveValue("24");
  await expect(editor).toHaveValue("var(--ds-space-6)");
  await inspector.getByRole("combobox", { name: "长度单位" }).selectOption("rem");
  await expect(inspector.getByRole("spinbutton", { name: "长度数值", exact: true })).toHaveValue("1.5");
  await expect(editor).toHaveValue("var(--ds-space-6)");
  await inspector.getByRole("spinbutton", { name: "长度数值", exact: true }).fill("2");
  await expect(editor).toHaveValue("2rem");
  await expect(canvas.locator('[data-foundation="--surface-padding"] .token-box-model')).toHaveCSS("padding-top", "32px");
  await inspector.getByRole("button", { name: "重置当前 token" }).click();
  await expect(editor).toHaveValue("var(--ds-space-6)");

  await groups.getByRole("button", { name: /^圆角/ }).click();
  await canvas.getByRole("button", { name: "编辑 --radius", exact: true }).click();
  await inspector.getByRole("spinbutton", { name: "圆角数值", exact: true }).fill("24");
  await expect(canvas.locator('[data-foundation="--radius"] .token-radius-shape')).toHaveCSS("border-top-left-radius", "24px");
  await inspector.getByRole("button", { name: "重置当前 token" }).click();

  await groups.getByRole("button", { name: /^字体/ }).click();
  await expect(canvas.locator('[data-foundation="--font-sans"]')).toBeVisible();
  await page.getByRole("textbox", { name: "字号样文", exact: true }).fill("Visual type 0123");
  const sizes = await page.locator("[data-font-size]").evaluateAll((elements) => elements.map((element) => Number.parseFloat(getComputedStyle(element).fontSize)));
  assert.ok(sizes.length >= 5 && sizes.every((size, index) => index === 0 || size > sizes[index - 1]), "type specimens use progressively larger real font sizes");
  await expect(page.locator('[data-font-size="text-base"]')).toHaveText("Visual type 0123");

  await groups.getByRole("button", { name: "动效", exact: true }).click();
  const motion = page.getByRole("region", { name: "动效预览", exact: true });
  await motion.getByRole("slider", { name: "动效时长", exact: true }).fill("1000");
  await motion.getByRole("button", { name: "重放", exact: true }).click();
  await motion.getByRole("slider", { name: "动效进度", exact: true }).fill("50");
  const sample = await page.locator(".motion-target").evaluate((element) => {
    const animation = element.getAnimations()[0];
    return { time: animation.currentTime, state: animation.playState, duration: animation.effect.getTiming().duration, transform: getComputedStyle(element).transform };
  });
  assert.equal(sample.time, 500);
  assert.equal(sample.state, "paused");
  assert.equal(sample.duration, 1000);
  await motion.getByRole("checkbox", { name: "减少动态效果" }).check();
  await expect(motion.getByRole("button", { name: "重放", exact: true })).toBeDisabled();
  await motion.getByRole("checkbox", { name: "减少动态效果" }).uncheck();

  // On a phone the inspector starts folded, selecting a specimen opens the same editor.
  await page.setViewportSize({ width: 390, height: 850 });
  await groups.getByRole("button", { name: /^间距/ }).click();
  await canvas.getByRole("button", { name: "编辑 --control-gap", exact: true }).click();
  await expect(page.locator(".workbench-inspector-disclosure")).toHaveAttribute("open", "");
  await expect(inspector.getByRole("spinbutton", { name: "长度数值", exact: true })).toHaveValue("8");
  await inspector.getByRole("spinbutton", { name: "长度数值", exact: true }).fill("16");
  await expect(canvas.locator('[data-foundation="--control-gap"] .token-box-model')).toHaveCSS("column-gap", "16px");
  await inspector.getByRole("button", { name: "重置当前 token" }).click();
  const mobile = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth }));
  assert.equal(mobile.width, mobile.viewport);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("button", { name: "恢复此主题", exact: true }).click();
  results.push({ scenario: "visual padding and radius edits, alias units, real typography, scrubbable canonical motion and mobile inspection", canvasWidth: width, fontSizes: sizes, motion: sample, mobile });
}
