import assert from "node:assert/strict";
import { expect } from "playwright/test";

export async function verifyThemes({ page, results }) {
  const style = page.getByRole("combobox", { name: "设计风格" });
  const editor = page.getByRole("textbox", { name: "CSS 值", exact: true });
  const search = page.getByRole("searchbox", { name: "搜索 token", exact: true });
  const navigation = page.getByRole("navigation", { name: "画布分类" });
  const primary = page.locator('[data-component="button"]').getByRole("button", { name: "default", exact: true });
  await navigation.getByRole("button", { name: "基础组件", exact: true }).click();
  await search.fill("--primary");
  await page.locator('[data-token="--primary"]').click();
  await page.getByRole("button", { name: "浅色", exact: true }).click();
  await expect(editor).toHaveValue("#1e40af");
  await style.selectOption("ocean");
  await expect(editor).not.toHaveValue("#1e40af");
  await editor.fill("#155e75");
  await expect(primary).toHaveCSS("background-color", "rgb(21, 94, 117)");
  await style.selectOption("default");
  await expect(editor).toHaveValue("#1e40af");
  await expect(primary).toHaveCSS("background-color", "rgb(30, 64, 175)");
  await style.selectOption("ocean");
  await expect(editor).toHaveValue("#155e75");

  // The semantic alias controls the actual recipe, and cyclic overrides are rejected.
  await navigation.getByRole("button", { name: "公共类", exact: true }).click();
  await search.fill("--grid-cell-size");
  await page.locator('[data-token="--grid-cell-size"]').click();
  await editor.fill("4rem");
  await expect(page.locator('[data-recipe="bg-grid"]')).toHaveCSS("background-size", "64px 64px, 64px 64px");
  await editor.fill("var(--grid-cell-size)");
  await expect(editor).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator('[data-recipe="bg-grid"]')).toHaveCSS("background-size", "64px 64px, 64px 64px");
  await page.getByRole("button", { name: "恢复此主题", exact: true }).click();
  await expect(editor).toHaveAttribute("aria-invalid", "false");
  await style.selectOption("default");
  await search.fill("--primary");
  await page.locator('[data-token="--primary"]').click();
  await search.clear();
  assert.equal(await page.getByTestId("preview").getAttribute("data-design-theme"), "default");
  results.push({ scenario: "style and mode draft isolation, real recipe geometry, alias cycle rejection" });
}
