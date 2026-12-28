/** @aiPurpose Observe actual CMS layout across every served locale, both viewport widths and both themes. */
import { deepStrictEqual } from "node:assert";
import { mkdir, writeFile } from "node:fs/promises";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { theme as antdTheme } from "antd";
import type { Page } from "playwright";

import { CMS_ENABLED } from "@xsaas/app/config/cms.ts";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { BLOG_COLLECTION_SLUG } from "@xsaas/saas-server/modules/content/blog-routing.ts";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { clickHydratedLocator } from "./app-frame";
import { captureCmsWorkflowFailure, cmsWorkflowTimeout, createCmsWorkflowEntry, createCmsWorkflowNavigation, finishCmsWorkflowSession, openCmsWorkflowPage, selectCmsWorkflowOption, startCmsWorkflowSession, type CmsWorkflowSession } from "./cms-workflow-fixture";

const artifactDirectory = "tmp/e2e/cms-ui-matrix";
const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
const combinations = ENABLED_LOCALES.flatMap((locale) => [390, 1440].flatMap((width) =>
  (["light", "dark"] as const).map((theme) => ({ locale, width, theme }))));
const observations: CmsLayoutObservation[] = [];
let session: CmsWorkflowSession;
let entryPath: string;
let entryTitle: string;
let navigationPath: string;
let navigationNode: { id: string; title: string };
let page: Page | undefined;
let pageErrors: string[] = [];

beforeAll(async () => {
  if (CMS_ENABLED) {
    await mkdir(artifactDirectory, { recursive: true });
    session = await startCmsWorkflowSession({ tag: "visual-matrix" });
    const entry = await createCmsWorkflowEntry({ session, label: "locale and theme layout" });
    entryPath = entry.path;
    entryTitle = entry.title;
    const navigation = await createCmsWorkflowNavigation({ session, names: ["visual group with a readable long title"] });
    navigationNode = navigation.nodes[0];
    navigationPath = `/admin/cms/navigation/${navigation.key}`;
  }
});

afterEach(async ({ task }) => {
  try {
    if (page && task.result?.state === "fail") {
      await captureCmsWorkflowFailure({ page, name: task.name });
    }
    deepStrictEqual(pageErrors, []);
  } finally {
    await page?.context().close();
    page = undefined;
    pageErrors = [];
  }
});

afterAll(async () => {
  if (session) {
    try {
      await writeFile(`${artifactDirectory}/observations.json`, JSON.stringify(observations, null, 2));
    } finally {
      await finishCmsWorkflowSession(session);
    }
  }
});

test.runIf(CMS_ENABLED).each(combinations)("observes CMS $locale at $width pixels in $theme", async ({ locale, width, theme }) => {
  const messages = await loadCatalog(locale);
  const copy = messages.Client.Admin.Cms;
  const navCopy = messages.Client.Admin.CmsTools.Navigation;
  const panelCopy = messages.Client.Admin.CmsTools.Panel;
  const token = antdTheme.getDesignToken({ algorithm: theme === "dark" ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm }).colorBgContainer;
  const expectedBackground = `rgb(${[1, 3, 5].map((offset) => Number.parseInt(token.slice(offset, offset + 2), 16)).join(", ")})`;
  const surfaces = [
    { name: "list", path: `/admin/cms/${BLOG_COLLECTION_SLUG}` },
    { name: "editor", path: entryPath },
    { name: "navigation", path: navigationPath },
  ];
  page = await openCmsWorkflowPage({ session, path: surfaces[0].path, locale, width, theme, errors: pageErrors });
  const current = page;
  for (const surface of surfaces) {
    if (surface.name !== "list") {
      await current.goto(new URL(localizedPathname({ pathname: surface.path, locale }), baseUrl).href);
    }
    await current.getByRole("heading", { level: 1 }).waitFor();
    if (surface.name === "list") {
      await current.getByRole("combobox", { name: copy.filterStatus, exact: true }).waitFor();
      await current.getByRole("link", { name: entryTitle, exact: true }).waitFor();
      await expect.poll(() => current.locator(".ant-spin-spinning").count(), { timeout: cmsWorkflowTimeout }).toBe(0);
      const account = current.getByRole("button", { name: messages.Client.Sidebar.user.account });
      await clickHydratedLocator(account);
      await current.locator(".ant-dropdown:visible").getByRole("menu").waitFor();
      await clickHydratedLocator(account);
      await current.locator(".ant-dropdown:visible").getByRole("menu").waitFor({ state: "hidden" });
    } else if (surface.name === "editor") {
      await current.locator('.tiptap[contenteditable="true"]').waitFor();
      await current.getByRole("button", { name: copy.saveDraft, exact: true }).waitFor();
      await expect.poll(() => current.getByRole("textbox", { name: copy.titleRequiredLabel, exact: true }).inputValue(), { timeout: cmsWorkflowTimeout }).toBe(entryTitle);
    } else {
      await current.getByRole("button", { name: navCopy.save, exact: true }).waitFor();
      await current.getByRole("tree").waitFor();
      await selectCmsWorkflowOption({ page: current, field: current.getByRole("combobox", { name: navCopy.locateNode, exact: true }), label: navigationNode.title, search: true });
      await expect.poll(() => current.getByRole("textbox", { name: panelCopy.title, exact: true }).inputValue(), { timeout: cmsWorkflowTimeout }).toBe(navigationNode.title);
      await current.locator(".ant-tree-node-selected").getByText(navigationNode.title, { exact: true }).waitFor();
    }
    await expect.poll(() => current.evaluate(() => document.documentElement.classList.contains("dark")), { timeout: cmsWorkflowTimeout }).toBe(theme === "dark");
    const themedSurface = surface.name === "list" ? current.locator(".ant-table") : current.locator(".ant-card").first();
    await expect.poll(() => themedSurface.evaluate((element) => getComputedStyle(element).backgroundColor), { timeout: cmsWorkflowTimeout }).toBe(expectedBackground);
    await current.evaluate(async () => {
      await document.fonts.ready;
      window.scrollTo(0, 0);
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });
    });
    const metrics = await current.evaluate(() => ({
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      documentWidth: document.documentElement.scrollWidth,
      documentHeight: document.documentElement.scrollHeight,
      mainCount: document.querySelectorAll("main").length,
      headingCount: document.querySelectorAll("h1").length,
      bodyTop: document.querySelector(".simple-editor-wrapper")?.getBoundingClientRect().top ?? null,
      saveTop: document.querySelector('button[form="cms-entry-form"][type="submit"]')?.getBoundingClientRect().top ?? null,
      navigation: (() => {
        const tree = document.querySelector(".cms-navigation-tree-scroll");
        if (!tree) {
          return null;
        }
        return {
          treeHeight: tree.clientHeight,
          treeContentHeight: tree.scrollHeight,
          parentTop: document.querySelector("#nav-node-parent")?.getBoundingClientRect().top ?? null,
          parentBottom: document.querySelector("#nav-node-parent")?.getBoundingClientRect().bottom ?? null,
          titles: Array.from(tree.querySelectorAll(".cms-navigation-row-title"), (element) => ({
            text: element.textContent,
            width: element.getBoundingClientRect().width,
            lines: element.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(element).lineHeight),
          })),
        };
      })(),
    }));
    const artifact = `${artifactDirectory}/${locale}-${width}-${theme}-${surface.name}`;
    const observation = { locale, theme, surface: surface.name, path: new URL(current.url()).pathname, screenshot: `${artifact}.png`, fixtureTitle: surface.name === "navigation" ? navigationNode.title : entryTitle, componentBackground: await themedSurface.evaluate((element) => getComputedStyle(element).backgroundColor), ...metrics };
    observations.push(observation);
    await current.screenshot({ path: observation.screenshot, fullPage: true });
    await writeFile(`${artifact}.aria.txt`, await current.locator("body").ariaSnapshot());
    expect(metrics.viewportWidth).toBe(width);
    expect(metrics.viewportHeight).toBe(1000);
    expect(metrics.documentWidth).toBeLessThanOrEqual(width + 1);
    expect(metrics.mainCount).toBe(1);
    expect(metrics.headingCount).toBe(1);
    if (surface.name === "editor") {
      expect(metrics.bodyTop).not.toBeNull();
      expect(metrics.bodyTop).toBeGreaterThanOrEqual(0);
      expect(metrics.bodyTop).toBeLessThan(1000);
      expect(metrics.saveTop).not.toBeNull();
      expect(metrics.saveTop).toBeGreaterThanOrEqual(0);
      expect(metrics.saveTop).toBeLessThan(1000);
    }
    if (surface.name === "navigation") {
      expect(metrics.navigation).not.toBeNull();
      if (!metrics.navigation) {
        throw new Error("Navigation measurements require the real tree");
      }
      expect(metrics.navigation.titles.length).toBeGreaterThan(0);
      for (const title of metrics.navigation.titles) {
        expect(title.width).toBeGreaterThanOrEqual(120);
        expect(title.lines).toBeLessThanOrEqual(8);
      }
      expect(metrics.navigation.parentTop).not.toBeNull();
      expect(metrics.navigation.parentTop).toBeGreaterThanOrEqual(0);
      expect(metrics.navigation.parentBottom).toBeLessThan(1000);
      if (width === 390) {
        expect(metrics.navigation.treeHeight).toBeLessThanOrEqual(350);
      }
    }
  }
}, scaleE2ETimeout(90_000));

interface CmsLayoutObservation {
  locale: string;
  theme: string;
  surface: string;
  path: string;
  screenshot: string;
  fixtureTitle: string;
  componentBackground: string;
  viewportWidth: number;
  viewportHeight: number;
  documentWidth: number;
  documentHeight: number;
  mainCount: number;
  headingCount: number;
  bodyTop: number | null;
  saveTop: number | null;
  navigation: {
    treeHeight: number;
    treeContentHeight: number;
    parentTop: number | null;
    parentBottom: number | null;
    titles: { text: string | null; width: number; lines: number }[];
  } | null;
}
