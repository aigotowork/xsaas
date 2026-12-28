import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { chromium } from "playwright";
import { expect } from "playwright/test";

const results = [];
const errors = [];
const failures = [];
const target = process.argv[2] ?? "http://127.0.0.1:5197/";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) {
      failures.push({ url: response.url(), status: response.status() });
    }
  });
  await page.goto(target);
  const foundation = page.getByRole("region", { name: "基础与主题", exact: true });
  const categories = foundation.getByRole("navigation", { name: "视觉用途" });
  await expect(categories.getByRole("button")).toHaveCount(7);
  const sampleValue = page.getByRole("textbox", { name: "定向样本值" });
  const compact = page.getByRole("complementary", { name: "紧凑视觉检查器" });
  function row(name) { return foundation.locator(`[data-foundation="${name}"]`).first(); }
  async function select(name) {
    await row(name).click();
    await expect(page.getByLabel("selected-token")).toHaveText(name);
    await expect(row(name)).toHaveAttribute("aria-pressed", "true");
  }

  await compact.evaluate((element) => { element.style.width = "220px"; element.style.maxWidth = "100%"; });

  // Every runtime binding stays discoverable without imposing source layers as the primary navigation.
  const names = await page.evaluate(() => window.foundationApi.tokens.map((token) => token.name));
  const discovered = new Set();
  for (const group of ["颜色", "间距", "尺寸", "描边", "圆角", "字体"]) {
    await categories.getByRole("button", { name: new RegExp("^" + group) }).click();
    for (const name of await foundation.locator("[data-foundation]").evaluateAll((elements) => elements.map((element) => element.getAttribute("data-foundation")))) {
      discovered.add(name);
    }
  }
  assert.deepEqual([...discovered].sort(), names.slice().sort());
  assert.equal(await foundation.getByRole("searchbox").count(), 0);
  const index = foundation.locator(".foundation-index");
  assert.equal(await index.getAttribute("open"), null);
  await expect(categories.getByRole("button", { name: /^字体/ })).toContainText("3");
  results.push({ scenario: "six visual uses, complete canonical discovery and a single collapsed source index", tokens: names.length });

  // A small length keeps 1:1 physical size, including when its expression is unchanged and an upstream alias changes.
  await categories.getByRole("button", { name: /^间距/ }).click();
  await select("--ds-space-unit");
  const ruler = row("--ds-space-4").locator(".token-ruler");
  const initial = Number(await ruler.getAttribute("data-pixels"));
  await sampleValue.fill("0.5rem");
  await expect.poll(async () => Number(await ruler.getAttribute("data-pixels"))).not.toBe(initial);
  const measure = await ruler.evaluate((element) => ({ actual: Number(element.dataset.pixels), scale: Number(element.dataset.scale), drawn: element.querySelector(".token-ruler-track").getBoundingClientRect().width }));
  assert.equal(measure.scale, 1);
  assert.ok(Math.abs(measure.actual - measure.drawn) < 0.1);
  await expect(compact.locator(".token-ruler")).toHaveAttribute("data-scale", "1");
  results.push({ scenario: "real ruler geometry and inherited alias updates without flattening values", measure });

  // Padding and gap affect different real layout properties, not a generic rectangle's width.
  await select("--surface-padding");
  await sampleValue.fill("1rem");
  await expect(row("--surface-padding").locator(".token-box-padding")).toHaveCSS("padding", "16px");
  await expect(compact.locator(".token-box-padding")).toHaveCSS("padding", "16px");
  await select("--control-gap");
  await sampleValue.fill("1.25rem");
  await expect(row("--control-gap").locator(".token-box-gap")).toHaveCSS("gap", "20px");
  const gap = await row("--control-gap").locator(".token-box-gap").evaluate((element) => {
    const children = [...element.querySelectorAll(".token-box-content")].map((child) => child.getBoundingClientRect());
    return children[1].left - children[0].right;
  });
  assert.equal(gap, 20);
  results.push({ scenario: "distinct padding/gap box models and shared compact specimen", gap });

  // Large content caps must retain their numeric differences and display a scaling factor instead of pretending to be 1:1.
  await categories.getByRole("button", { name: /^尺寸/ }).click();
  const large = [];
  for (const [name, value] of [["--ds-content-detail", "120rem"], ["--ds-content-editor", "200rem"]]) {
    await select(name);
    await sampleValue.fill(value);
    const sample = row(name).locator(".token-ruler");
    await expect.poll(async () => Number(await sample.getAttribute("data-scale"))).toBeGreaterThan(1);
    const measurement = await sample.evaluate((element) => ({ name: element.closest("[data-foundation]").getAttribute("data-foundation"), pixels: Number(element.dataset.pixels), scale: Number(element.dataset.scale), width: element.clientWidth, drawn: element.querySelector(".token-ruler-track").getBoundingClientRect().width, label: element.innerText }));
    assert.ok(Math.abs(measurement.pixels / measurement.scale - measurement.drawn) < 0.1);
    assert.ok(measurement.drawn <= measurement.width);
    assert.ok(measurement.label.includes("缩放"));
    large.push(measurement);
  }
  assert.notEqual(large[0].pixels, large[1].pixels);
  assert.notEqual(large[0].scale, large[1].scale);
  await select("--admin-header-height");
  await sampleValue.fill("3rem");
  await expect(row("--admin-header-height").locator(".token-height-example > span").first()).toHaveCSS("height", "48px");
  await select("--grid-cell-size");
  await sampleValue.fill("2rem");
  await expect(row("--grid-cell-size").locator(".token-grid-example")).toHaveCSS("background-size", "32px 32px, 32px 32px");
  results.push({ scenario: "explicit scaled large rulers with real end values and an actual CSS grid", large });

  await categories.getByRole("button", { name: /^描边/ }).click();
  await select("--border-width");
  await sampleValue.fill("3px");
  await expect(row("--border-width").locator(".token-border-line")).toHaveCSS("border-top-width", "3px");
  await expect(compact.locator(".token-border-control")).toHaveCSS("border-left-width", "3px");
  await categories.getByRole("button", { name: /^圆角/ }).click();
  await select("--radius");
  await sampleValue.fill("1rem");
  await expect(row("--radius").locator(".token-radius-shape")).toHaveCSS("border-top-left-radius", "16px");
  await select("--ds-radius-offset-lg");
  await sampleValue.fill("0.375rem");
  await expect(row("--radius-sm").locator(".token-radius-shape")).toHaveCSS("border-top-left-radius", "10px");
  await expect(row("--ds-radius-offset-lg").locator(".token-radius-shape")).toHaveCSS("border-top-left-radius", "10px");
  results.push({ scenario: "real line width, rounded outline, subtractive offset and derived radius" });

  await categories.getByRole("button", { name: /^字体/ }).click();
  await select("--font-mono");
  await sampleValue.fill("monospace");
  await expect(row("--font-mono").locator(".token-font-example")).toHaveCSS("font-family", "monospace");
  await page.getByRole("textbox", { name: "字号样文" }).fill("中英文 Ag0123");
  const sizes = await foundation.locator("[data-font-size]").evaluateAll((elements) => elements.map((element) => ({ name: element.dataset.fontSize, size: Number.parseFloat(getComputedStyle(element).fontSize), text: element.textContent })));
  assert.ok(sizes.length > 1);
  assert.ok(sizes.every((item) => item.text === "中英文 Ag0123"));
  assert.ok(sizes.every((item, index) => index === 0 || item.size > sizes[index - 1].size));
  await expect(foundation.getByText("Tailwind 字号 · 本地预览", { exact: false })).toBeVisible();
  await categories.getByRole("button", { name: /^间距/ }).click();
  await categories.getByRole("button", { name: /^字体/ }).click();
  await expect(page.getByRole("textbox", { name: "字号样文" })).toHaveValue("中英文 Ag0123");
  results.push({ scenario: "actual font stacks and explicitly local Tailwind type scale", sizes });

  await categories.getByRole("button", { name: /^颜色/ }).click();
  await select("--primary");
  await sampleValue.fill("#1565c0");
  await expect(row("--primary").locator(".token-color-pair")).toHaveCSS("background-color", "rgb(21, 101, 192)");
  await select("--primary-foreground");
  await sampleValue.fill("#ffffff");
  await expect(row("--primary-foreground").locator(".token-color-pair")).toHaveCSS("background-color", "rgb(21, 101, 192)");
  await expect(compact.locator(".token-color-pair")).toHaveCSS("color", "rgb(255, 255, 255)");
  await row("--primary").focus();
  await page.keyboard.press("Enter");
  await expect(row("--primary")).toHaveAttribute("aria-pressed", "true");
  results.push({ scenario: "paired text/surface colors and keyboard selection" });

  await categories.getByRole("button", { name: "动效", exact: true }).click();
  await expect(page.getByRole("region", { name: "动效预览", exact: true })).toBeVisible();
  results.push({ scenario: "canonical motion lab integration as a separate local preview" });

  const geometry = [];
  for (const width of [390, 640, 1280]) {
    await page.setViewportSize({ width, height: 700 });
    for (const group of ["颜色", "间距", "尺寸", "描边", "圆角", "字体", "动效"]) {
      await categories.getByRole("button", { name: new RegExp("^" + group) }).click();
      const dimensions = await foundation.evaluate((element) => ({ client: element.clientWidth, scroll: element.scrollWidth, document: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth }));
      assert.ok(dimensions.scroll <= dimensions.client && dimensions.document <= dimensions.viewport, `${width}/${group}: ${JSON.stringify(dimensions)}`);
      geometry.push({ width, group, ...dimensions });
    }
  }
  results.push({ scenario: "six categories at narrow, medium and wide widths without horizontal overflow", geometry });

  const require = createRequire(import.meta.resolve("@storybook/addon-a11y"));
  await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  const audits = [];
  for (const group of ["颜色", "间距", "尺寸", "描边", "圆角", "字体"]) {
    await categories.getByRole("button", { name: new RegExp("^" + group) }).click();
    audits.push(await foundation.evaluate(async (element) => {
      const result = await window.axe.run(element, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] } });
      return { passes: result.passes.length, violations: result.violations.map((item) => ({ id: item.id, nodes: item.nodes.map((node) => node.target) })), incomplete: result.incomplete.map((item) => item.id) };
    }));
  }
  assert.deepEqual(audits.flatMap((item) => item.violations), []);
  assert.deepEqual(errors, []);
  assert.deepEqual(failures, []);
  results.push({ scenario: "scoped automated accessibility and runtime errors", audits });
  const evidence = new URL("../../../../verification/visual-foundations/", import.meta.url);
  await mkdir(evidence, { recursive: true });
  await writeFile(new URL("browser-report.json", evidence), JSON.stringify({ target, results, errors, failures }, null, 2) + "\n");
  console.log(JSON.stringify({ scenarios: results.length, tokens: names.length, errors, failures }));
} finally {
  await browser.close();
}
