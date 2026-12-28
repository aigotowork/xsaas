import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { expect } from "playwright/test";
import scss from "postcss-scss";

const target = process.argv[2] ?? "http://127.0.0.1:5197/";
const results = [];
const errors = [];
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(target);
  await expect(page.getByRole("region", { name: "基础与主题", exact: true })).toBeVisible();

  // Source coverage includes runtime scales/aliases; build-time conditions cannot enter a draft.
  const contract = await page.evaluate(() => {
    const api = window.foundationApi;
    const draft = api.makeDraft({ name: "Four contexts", overrides: api.emptyOverrides() });
    return { names: api.tokens.map((token) => token.name), count: api.tokens.length, derived: api.derivedCount, breakpoints: api.buildTimeTokens, draft, required: ["--ds-space-unit", "--surface-padding", "--font-sans", "--radius-sm", "--color-primary"].map((name) => api.tokens.some((token) => token.name === name)) };
  });
  const expectedNames = new Set();
  const canonical = new URL("../../../../../../packages/ui/src/", import.meta.url);
  for (const path of ["tokens/foundations.tokens.css", "tokens/semantic.tokens.css", "themes/default.theme.css", "themes/ocean.theme.css", "adapters/tailwind/theme.css"]) {
    scss.parse(await readFile(new URL(path, canonical), "utf8")).walkDecls(/^--/, (decl) => expectedNames.add(decl.prop));
  }
  assert.deepEqual([...contract.names].sort(), [...expectedNames].sort());
  assert.ok(contract.count > 0 && contract.derived > 0);
  assert.ok(contract.required.every(Boolean));
  assert.ok(contract.breakpoints.every((token) => token.name.startsWith("$")));
  assert.equal(contract.draft.schemaVersion, 2);
  assert.deepEqual(Object.keys(contract.draft.overrides).sort(), ["default", "ocean"]);
  const discovered = new Set();
  const categories = page.getByRole("navigation", { name: "视觉用途" });
  for (const name of ["颜色", "间距", "尺寸", "描边", "圆角", "字体"]) {
    await categories.getByRole("button", { name: new RegExp("^" + name) }).click();
    for (const name of await page.locator("[data-foundation]").evaluateAll((elements) => elements.map((element) => element.getAttribute("data-foundation")))) {
      discovered.add(name);
    }
  }
  assert.deepEqual([...discovered].sort(), contract.names.slice().sort());
  await categories.getByRole("button", { name: /^尺寸/ }).click();
  await page.getByRole("button", { name: "编辑 --grid-cell-size", exact: true }).click();
  await expect(page.getByLabel("selected-token")).toHaveText("--grid-cell-size");
  results.push({ scenario: "canonical runtime tokens, aliases, build-time separation and editor selection", ...contract, draft: undefined });

  // Four independent cells must round-trip, while references remain expressions rather than copied values.
  const roundtrip = await page.evaluate(() => {
    const api = window.foundationApi;
    const overrides = api.emptyOverrides();
    overrides.default.light["--primary"] = "#234567";
    overrides.default.dark["--primary"] = "#cdefab";
    overrides.ocean.light["--ds-space-unit"] = "0.5rem";
    overrides.ocean.dark["--control-gap"] = "var(--ds-space-3)";
    const draft = api.makeDraft({ name: "Separate cells", overrides });
    const parsed = api.parseDraft(JSON.stringify(draft));
    return { same: JSON.stringify(parsed) === JSON.stringify(draft), css: api.draftCss(overrides), overrides: parsed.overrides };
  });
  assert.equal(roundtrip.same, true);
  assert.equal(roundtrip.overrides.ocean.dark["--control-gap"], "var(--ds-space-3)");
  for (const selector of ['[data-design-theme="default"]:not(.dark)', '[data-design-theme="default"].dark', '[data-design-theme="ocean"]:not(.dark)', '[data-design-theme="ocean"].dark']) {
    assert.ok(roundtrip.css.includes(selector));
  }
  results.push({ scenario: "four style/mode cells, retained references and JSON/CSS roundtrip" });

  // Validate from contract invariants, including failures reachable only through another token's alias.
  const validation = await page.evaluate(() => {
    const api = window.foundationApi;
    const cases = [
      ["unknown reference", "--primary", "var(--not-managed)"],
      ["direct cycle", "--primary", "var(--primary)"],
      ["alias cycle", "--ds-space-unit", "var(--control-gap)"],
      ["wrong color type", "--primary", "2rem"],
      ["negative length", "--grid-cell-size", "-1rem"],
      ["negative calculation", "--grid-cell-size", "calc(1rem - 2rem)"],
      ["percentage length", "--layout-detail-max", "50%"],
      ["zero spacing", "--ds-space-unit", "0px"],
      ["radius relationship", "--ds-radius-offset-lg", "1rem"],
      ["oversized length", "--layout-detail-max", "999999px"],
      ["rule injection", "--primary", "red; color:blue"],
      ["external asset", "--primary", "url(https://invalid.example/a.svg)"],
      ["unclosed function", "--grid-cell-size", "calc(2rem"],
      ["unclosed font string", "--font-sans", '"Unclosed font'],
    ];
    const failures = cases.map(([name, key, value]) => ({ name, error: api.validateValue({ token: api.tokens.find((token) => token.name === key), value, style: "default", mode: "light", overrides: api.emptyOverrides() }) }));
    const valid = api.validateValue({ token: api.tokens.find((token) => token.name === "--control-gap"), value: "calc(var(--ds-space-unit) * 5)", style: "ocean", mode: "dark", overrides: api.emptyOverrides() });
    const original = api.makeDraft({ name: "Atomic import", overrides: api.emptyOverrides() });
    const malformed = structuredClone(original);
    malformed.overrides.default.light["--primary"] = "#123456";
    malformed.overrides.ocean.dark["--unknown"] = "red";
    let rejected = false;
    try { api.parseDraft(JSON.stringify(malformed)); } catch { rejected = true; }
    const shapeCases = [
      { ...original, schemaVersion: 1 },
      { ...original, base: "different" },
      { ...original, surprise: true },
      { ...original, name: "" },
      { ...original, overrides: { ...original.overrides, garden: {} } },
      { ...original, overrides: { ...original.overrides, default: { ...original.overrides.default, sepia: {} } } },
    ].map((draft) => { try { api.parseDraft(JSON.stringify(draft)); return false; } catch { return true; } });
    return { failures, valid, rejected, unchanged: Object.keys(original.overrides.default.light).length === 0, shapeCases };
  });
  assert.deepEqual(validation.failures.filter((item) => !item.error), []);
  assert.equal(validation.valid, "");
  assert.ok(validation.rejected && validation.unchanged && validation.shapeCases.every(Boolean));
  results.push({ scenario: "invalid CSS, dependency cycles, derived radius, strict schema and atomic rejection", ...validation });

  const grid = page.locator('[data-recipe="bg-grid"]');
  assert.notEqual(await grid.evaluate((element) => getComputedStyle(element).backgroundImage), "none");
  const canvas = page.getByTestId("foundation-canvas");
  const beforeGrid = await grid.evaluate((element) => getComputedStyle(element).backgroundSize);
  await canvas.evaluate((element) => element.style.setProperty("--grid-cell-size", "2rem"));
  await expect(grid).toHaveCSS("background-size", "32px 32px, 32px 32px");
  assert.notEqual(beforeGrid, "32px 32px");
  await canvas.evaluate((element) => element.style.setProperty("--layout-detail-max", "24rem"));
  await expect(page.locator('[data-recipe="admin-page-detail"]')).toHaveCSS("max-width", "384px");
  await page.getByRole("combobox", { name: "后台页面变体" }).selectOption("admin-page-editor");
  await expect(page.locator('[data-recipe="admin-page-editor"]')).toBeVisible();
  await page.getByRole("combobox", { name: "后台页面变体" }).selectOption("admin-page-workbench");
  await expect(page.locator('[data-recipe="admin-page-workbench"] .ant-pro-page-container-children-container')).toHaveCSS("min-width", "0px");
  await page.getByRole("button", { name: "打开导航样本" }).click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toBeVisible();
  await expect(drawer.locator(".ant-drawer-body")).toHaveCSS("padding", "0px");
  await drawer.getByRole("button", { name: "返回样本" }).click();
  await expect(drawer).toBeHidden();
  results.push({ scenario: "canonical grid variables, admin widths/variants and real Drawer interaction" });

  const stylesSeen = [];
  for (const style of ["default", "ocean"]) {
    await page.getByRole("combobox", { name: "test-style" }).selectOption(style);
    for (const mode of ["light", "dark"]) {
      await page.getByRole("combobox", { name: "test-mode" }).selectOption(mode);
      const color = await canvas.evaluate((element) => getComputedStyle(element).getPropertyValue("--primary").trim());
      const expected = await page.evaluate(({ style, mode }) => window.foundationApi.baseValues({ style, mode })["--primary"], { style, mode });
      assert.equal(color, expected);
      stylesSeen.push({ style, mode, primary: color });
    }
  }
  results.push({ scenario: "canonical default/ocean × light/dark switching", stylesSeen });

  const scroll = page.getByRole("region", { name: "scroll-fade-y 滚动样本", exact: true });
  await scroll.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  await expect(scroll.locator("..").getByRole("status")).toHaveText("终点");
  await page.getByRole("combobox", { name: "滚动衰减方向" }).selectOption("rtl");
  const masks = await page.locator(".recipe-scroll-port").evaluateAll((elements) => elements.map((element) => ({ name: element.getAttribute("data-recipe"), mask: getComputedStyle(element).maskImage, overflow: element.scrollHeight > element.clientHeight || element.scrollWidth > element.clientWidth })));
  assert.equal(masks.find((item) => item.name === "scroll-fade-none").mask, "none");
  assert.ok(masks.filter((item) => item.name !== "scroll-fade-none").every((item) => item.mask !== "none"));
  assert.ok(masks.every((item) => item.overflow));
  results.push({ scenario: "vendor fade variants, real overflow, terminal scroll state and RTL", masks });

  const geometry = [];
  const expandedPadding = await grid.evaluate((element) => getComputedStyle(element).paddingInlineStart);
  await canvas.evaluate((element) => element.style.setProperty("--layout-gutter-compact", "17px"));
  const compact = Number.parseFloat(contract.breakpoints.find((token) => token.name === "$compact-max").value);
  for (const width of [390, compact, compact + 1, 1024, 1440]) {
    await page.setViewportSize({ width, height: 700 });
    const measured = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth, padding: getComputedStyle(document.querySelector(".ant-pro-page-container-children-container")).paddingInlineStart }));
    assert.ok(measured.content <= measured.viewport, `horizontal overflow at ${width}: ${JSON.stringify(measured)}`);
    geometry.push({ width, ...measured });
  }
  assert.equal(geometry.find((item) => item.width === compact).padding, "17px");
  assert.equal(geometry.find((item) => item.width === compact + 1).padding, expandedPadding);
  results.push({ scenario: "narrow/desktop layout and actual Sass compact boundary", geometry });
  assert.deepEqual(errors, []);
  const evidence = new URL("../../../../../../tmp/design-system-foundations/", import.meta.url);
  await mkdir(evidence, { recursive: true });
  await writeFile(new URL("report.json", evidence), JSON.stringify({ target, results, errors }, null, 2) + "\n");
  console.log(JSON.stringify({ scenarios: results.length, tokens: contract.count, recipeVariants: masks.length, errors }));
} finally {
  await browser.close();
}
