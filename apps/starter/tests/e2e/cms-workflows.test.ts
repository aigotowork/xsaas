/** @aiPurpose Verify CMS publication, scheduling, history, translation and navigation through real controls and persisted facts. */
import { deepStrictEqual } from "node:assert";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import type { Page, Route } from "playwright";

import { CMS_ENABLED } from "@xsaas/app/config/cms.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES, LOCALE_LABELS } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { BLOG_COLLECTION_SLUG } from "@xsaas/saas-server/modules/content/blog-routing.ts";
import { SCHEDULED_JOB_TYPES } from "@xsaas/saas-server/modules/scheduler/jobs.ts";
import { clickHydratedLocator } from "./app-frame";
import { scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { captureCmsWorkflowFailure, cmsWorkflowTimeout, createCmsWorkflowEntry, createCmsWorkflowNavigation, fillCmsWorkflowField, finishCmsWorkflowSession, openCmsWorkflowPage, selectCmsWorkflowOption, startCmsWorkflowSession, type CmsWorkflowSession } from "./cms-workflow-fixture";

const [cms, navigation, panel] = await Promise.all([
  getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Admin.Cms" }),
  getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Admin.CmsTools.Navigation" }),
  getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Admin.CmsTools.Panel" }),
]);
const alternateLocale = ENABLED_LOCALES.find((locale) => locale !== DEFAULT_LOCALE);
let session: CmsWorkflowSession;
let page: Page | undefined;
let pageErrors: string[] = [];

beforeAll(async () => {
  if (CMS_ENABLED) {
    session = await startCmsWorkflowSession({ tag: "workflows" });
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
    await finishCmsWorkflowSession(session);
  }
});

test.runIf(CMS_ENABLED)("publishes an isolated draft and reloads the saved public state", async () => {
  const entry = await createCmsWorkflowEntry({ session, label: "publication" });
  const current = await openPage({ path: entry.path });
  const publicPath = localizedPathname({ pathname: `/blog/${entry.slug}`, locale: DEFAULT_LOCALE });
  const draft = await current.request.get(publicPath);
  expect(draft.status()).toBe(404);
  await draft.dispose();

  await selectCmsWorkflowOption({ page: current, field: current.getByRole("combobox", { name: cms("status"), exact: true }), label: cms("statusPublished") });
  await clickHydratedLocator(current.getByRole("button", { name: cms("publishEntry"), exact: true }));
  await current.getByText(cms("entryUpdated"), { exact: true }).waitFor();
  await expect.poll(() => queryLocalD1({ sql: `select status from cms_entry where id = ${sqlStringLiteral(entry.id)};` }), { timeout: cmsWorkflowTimeout }).toBe("published");
  await current.reload();
  await current.getByRole("button", { name: cms("publishEntry"), exact: true }).waitFor();
  await expect.poll(() => current.getByLabel(cms("titleRequiredLabel"), { exact: true }).inputValue(), { timeout: cmsWorkflowTimeout }).toBe(entry.title);
  const response = await current.request.get(publicPath);
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain(entry.body);
  await response.dispose();
}, scaleE2ETimeout(60_000));

test.runIf(CMS_ENABLED).each(["America/Los_Angeles", "Asia/Shanghai"])("persists a future schedule in %s and clears it on withdrawal", async (timezoneId) => {
  const entry = await createCmsWorkflowEntry({ session, label: "schedule" });
  const current = await openPage({ path: entry.path, timezoneId });
  expect(await current.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)).toBe(timezoneId);
  await selectCmsWorkflowOption({ page: current, field: current.getByRole("combobox", { name: cms("status"), exact: true }), label: cms("statusScheduled") });
  const date = current.getByLabel(cms("publishDateRequired"), { exact: true });
  const schedule = await current.evaluate(() => {
    const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    future.setSeconds(0, 0);
    const local = new Date(future.getTime() - future.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
    const past = new Date(future.getTime() - 8 * 24 * 60 * 60 * 1000);
    return {
      local,
      unix: Math.floor(future.getTime() / 1000),
      past: new Date(past.getTime() - past.getTimezoneOffset() * 60_000).toISOString().slice(0, 16),
    };
  });
  const readJobs = () => queryLocalD1({ sql: `select count(*) from scheduled_job where type = ${sqlStringLiteral(SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY)} and json_extract(payload, '$.entryId') = ${sqlStringLiteral(entry.id)};` });
  await fillCmsWorkflowField({ field: date, value: schedule.past });
  expect(await date.evaluate((input) => input instanceof HTMLInputElement && input.validity.rangeUnderflow)).toBe(true);
  await clickHydratedLocator(current.getByRole("button", { name: cms("saveSchedule"), exact: true }));
  expect(await queryLocalD1({ sql: `select status, publishedAt from cms_entry where id = ${sqlStringLiteral(entry.id)};` })).toBe("draft|");

  await fillCmsWorkflowField({ field: date, value: schedule.local });
  await clickHydratedLocator(current.getByRole("button", { name: cms("saveSchedule"), exact: true }));
  await current.getByText(cms("entryUpdated"), { exact: true }).waitFor();
  await expect.poll(() => queryLocalD1({ sql: `select status, publishedAt from cms_entry where id = ${sqlStringLiteral(entry.id)};` }), { timeout: cmsWorkflowTimeout }).toBe(`scheduled|${schedule.unix}`);
  expect(await readJobs()).toBe("1");
  await current.reload();
  await expect.poll(() => date.inputValue(), { timeout: cmsWorkflowTimeout }).toBe(schedule.local);

  await selectCmsWorkflowOption({ page: current, field: current.getByRole("combobox", { name: cms("status"), exact: true }), label: cms("statusDraft") });
  await clickHydratedLocator(current.getByRole("button", { name: cms("saveDraft"), exact: true }));
  await current.getByText(cms("entryUpdated"), { exact: true }).waitFor();
  await expect.poll(() => queryLocalD1({ sql: `select status, publishedAt from cms_entry where id = ${sqlStringLiteral(entry.id)};` }), { timeout: cmsWorkflowTimeout }).toBe("draft|");
  expect(await readJobs()).toBe("0");
  await current.reload();
  await current.getByRole("button", { name: cms("saveDraft"), exact: true }).waitFor();
  expect(await date.count()).toBe(0);
  const savedTitle = `${entry.title} after withdrawing schedule`;
  await fillCmsWorkflowField({ field: current.getByLabel(cms("titleRequiredLabel"), { exact: true }), value: savedTitle });
  await clickHydratedLocator(current.getByRole("button", { name: cms("saveDraft"), exact: true }));
  await current.getByText(cms("entryUpdated"), { exact: true }).waitFor();
  await expect.poll(() => queryLocalD1({ sql: `select status, publishedAt, title from cms_entry where id = ${sqlStringLiteral(entry.id)};` }), { timeout: cmsWorkflowTimeout }).toBe(`draft||${savedTitle}`);
}, scaleE2ETimeout(75_000));

test.runIf(CMS_ENABLED)("protects the latest version and restores an older version only after confirmation", async () => {
  const entry = await createCmsWorkflowEntry({ session, label: "history" });
  const current = await openPage({ path: entry.path });
  const title = current.getByLabel(cms("titleRequiredLabel"), { exact: true });
  for (const suffix of ["revision one", "revision two"]) {
    const value = `${entry.title} ${suffix}`;
    await fillCmsWorkflowField({ field: title, value });
    await clickHydratedLocator(current.getByRole("button", { name: cms("saveDraft"), exact: true }));
    await current.getByText(cms("entryUpdated"), { exact: true }).waitFor();
    await expect.poll(() => queryLocalD1({ sql: `select title from cms_entry where id = ${sqlStringLiteral(entry.id)};` }), { timeout: cmsWorkflowTimeout }).toBe(value);
  }
  await expect.poll(() => queryLocalD1({ sql: `select count(*) from cms_entry_version where entryId = ${sqlStringLiteral(entry.id)};` }), { timeout: cmsWorkflowTimeout }).toBe("3");
  await clickHydratedLocator(current.getByRole("button", { name: cms("versionHistoryButton"), exact: false }));
  const drawer = current.getByRole("dialog", { name: cms("versionHistory"), exact: true });
  await clickHydratedLocator(drawer.getByRole("button", { name: cms("versionNumber", { number: 3 }), exact: false }));
  expect(await drawer.getByRole("button", { name: cms("currentVersion"), exact: true }).isDisabled()).toBe(true);
  expect(await drawer.getByRole("button", { name: cms("deleteVersion"), exact: true }).count()).toBe(0);

  await clickHydratedLocator(drawer.getByRole("button", { name: cms("versionNumber", { number: 1 }), exact: false }));
  await clickHydratedLocator(drawer.getByRole("button", { name: cms("restoreVersion"), exact: true }));
  const confirmation = current.getByRole("dialog", { name: cms("restoreVersionTitle"), exact: true });
  await clickHydratedLocator(confirmation.getByRole("button", { name: cms("cancel"), exact: true }));
  await confirmation.waitFor({ state: "hidden" });
  expect(await queryLocalD1({ sql: `select title from cms_entry where id = ${sqlStringLiteral(entry.id)};` })).toBe(`${entry.title} revision two`);
  expect(await queryLocalD1({ sql: `select count(*) from cms_entry_version where entryId = ${sqlStringLiteral(entry.id)};` })).toBe("3");

  await clickHydratedLocator(drawer.getByRole("button", { name: cms("restoreVersion"), exact: true }));
  await clickHydratedLocator(confirmation.getByRole("button", { name: cms("restore"), exact: true }));
  await expect.poll(() => title.inputValue(), { timeout: cmsWorkflowTimeout }).toBe(entry.title);
  expect(await queryLocalD1({ sql: `select count(*) from cms_entry_version where entryId = ${sqlStringLiteral(entry.id)};` })).toBe("4");
  await current.reload();
  await expect.poll(() => title.inputValue(), { timeout: cmsWorkflowTimeout }).toBe(entry.title);
  expect(await queryLocalD1({ sql: `select title from cms_entry where id = ${sqlStringLiteral(entry.id)};` })).toBe(entry.title);
}, scaleE2ETimeout(90_000));

test.runIf(CMS_ENABLED && Boolean(alternateLocale))("creates, edits, reloads and switches a manual translation without changing its source", async () => {
  if (!alternateLocale) {
    throw new Error("Expected another enabled content locale.");
  }
  const entry = await createCmsWorkflowEntry({ session, label: "manual translation" });
  const current = await openPage({ path: entry.path });
  await clickHydratedLocator(current.getByRole("checkbox", { name: cms("autoTranslate"), exact: true }));
  await clickHydratedLocator(current.getByTitle(cms("translationCreateTitle", { language: LOCALE_LABELS[alternateLocale] }), { exact: true }));
  await current.waitForURL((url) => url.pathname !== localizedPathname({ pathname: entry.path, locale: DEFAULT_LOCALE }) && url.pathname.includes(`/admin/cms/${BLOG_COLLECTION_SLUG}/`));
  const translatedId = new URL(current.url()).pathname.split("/").at(-1);
  expect(translatedId).toBeTruthy();
  expect(await queryLocalD1({ sql: `select title, locale from cms_entry where id = ${sqlStringLiteral(translatedId ?? "")};` })).toBe(`${entry.title}|${alternateLocale}`);
  const translatedTitle = `Manual ${LOCALE_LABELS[alternateLocale]} ${entry.slug}`;
  await fillCmsWorkflowField({ field: current.getByLabel(cms("titleRequiredLabel"), { exact: true }), value: translatedTitle });
  await clickHydratedLocator(current.getByRole("button", { name: cms("saveDraft"), exact: true }));
  await current.getByText(cms("entryUpdated"), { exact: true }).waitFor();
  await expect.poll(() => queryLocalD1({ sql: `select title, locale from cms_entry where id = ${sqlStringLiteral(translatedId ?? "")};` }), { timeout: cmsWorkflowTimeout }).toBe(`${translatedTitle}|${alternateLocale}`);
  await current.reload();
  await expect.poll(() => current.getByLabel(cms("titleRequiredLabel"), { exact: true }).inputValue(), { timeout: cmsWorkflowTimeout }).toBe(translatedTitle);
  await clickHydratedLocator(current.getByTitle(cms("translationEditTitle", { language: LOCALE_LABELS[DEFAULT_LOCALE] }), { exact: true }));
  await current.waitForURL((url) => url.pathname === localizedPathname({ pathname: entry.path, locale: DEFAULT_LOCALE }));
  await expect.poll(() => current.getByLabel(cms("titleRequiredLabel"), { exact: true }).inputValue(), { timeout: cmsWorkflowTimeout }).toBe(entry.title);
  expect(await queryLocalD1({ sql: `select title from cms_entry where id = ${sqlStringLiteral(entry.id)};` })).toBe(entry.title);
}, scaleE2ETimeout(75_000));

test.runIf(CMS_ENABLED && Boolean(alternateLocale))("cancels dirty translation creation and retains input when its AI-enabled request fails", async () => {
  if (!alternateLocale) {
    throw new Error("Expected another enabled content locale.");
  }
  const entry = await createCmsWorkflowEntry({ session, label: "translation failure" });
  const current = await openPage({ path: entry.path });
  const dirty = `${entry.title} unsaved`;
  const title = current.getByLabel(cms("titleRequiredLabel"), { exact: true });
  await fillCmsWorkflowField({ field: title, value: dirty });
  const create = current.getByTitle(cms("translationCreateTitle", { language: LOCALE_LABELS[alternateLocale] }), { exact: true });
  await clickHydratedLocator(create);
  const confirmation = current.getByRole("dialog", { name: cms("confirmTitle"), exact: true });
  await clickHydratedLocator(confirmation.getByRole("button", { name: cms("cancel"), exact: true }));
  await confirmation.waitFor({ state: "hidden" });
  expect(await title.inputValue()).toBe(dirty);
  expect(await siblingCount(entry.slug)).toBe("1");

  let failedRequests = 0;
  const failTranslation = async (route: Route) => {
    const request = route.request();
    if (request.method() === "POST" && request.postData()?.includes("targetLocale") && request.postData()?.includes(entry.slug)) {
      failedRequests += 1;
      await route.fulfill({ status: 503, contentType: "text/plain", body: "Synthetic CMS acceptance transport failure" });
    } else {
      await route.continue();
    }
  };
  await current.route("**/*", failTranslation);
  try {
    await clickHydratedLocator(create);
    await clickHydratedLocator(confirmation.getByRole("button", { name: cms("leaveEditor"), exact: true }));
    await current.getByRole("alert").filter({ hasText: cms("translationCreateError") }).waitFor();
    expect(failedRequests).toBe(1);
    expect(await title.inputValue()).toBe(dirty);
    expect(await siblingCount(entry.slug)).toBe("1");
    expect(new URL(current.url()).pathname).toBe(localizedPathname({ pathname: entry.path, locale: DEFAULT_LOCALE }));
  } finally {
    await current.unroute("**/*", failTranslation);
  }
}, scaleE2ETimeout(60_000));

test.runIf(CMS_ENABLED)("saves navigation parent and sibling order and retains both after reload", async () => {
  const { key, nodes } = await createCmsWorkflowNavigation({ session, names: ["parent", "first", "second"] });
  const [parent, first, second] = nodes;
  const current = await openPage({ path: `/admin/cms/navigation/${key}` });
  for (const child of [first, second]) {
    await selectCmsWorkflowOption({ page: current, field: current.getByRole("combobox", { name: navigation("locateNode"), exact: true }), label: child.title, search: true });
    await expect.poll(() => current.getByLabel(panel("title"), { exact: true }).inputValue(), { timeout: cmsWorkflowTimeout }).toBe(child.title);
    await selectCmsWorkflowOption({ page: current, field: current.getByRole("combobox", { name: panel("parent"), exact: true }), label: parent.title, search: true });
  }
  await clickHydratedLocator(current.getByRole("button", { name: panel("moveUp"), exact: true }));
  await clickHydratedLocator(current.getByRole("button", { name: navigation("save"), exact: true }));
  const readChildren = () => queryLocalD1({ sql: `select id, parentId, sortOrder from cms_navigation_item where parentId = ${sqlStringLiteral(parent.id)} order by sortOrder;` });
  const expected = `${second.id}|${parent.id}|0\n${first.id}|${parent.id}|1`;
  await expect.poll(readChildren, { timeout: cmsWorkflowTimeout }).toBe(expected);
  await expect.poll(() => current.getByRole("button", { name: navigation("save"), exact: true }).isDisabled(), { timeout: cmsWorkflowTimeout }).toBe(true);
  await current.reload();
  await selectCmsWorkflowOption({ page: current, field: current.getByRole("combobox", { name: navigation("locateNode"), exact: true }), label: second.title, search: true });
  await expect.poll(() => current.getByLabel(panel("title"), { exact: true }).inputValue(), { timeout: cmsWorkflowTimeout }).toBe(second.title);
  expect(await current.locator("#nav-node-parent").evaluate((input) => input.closest(".ant-select")?.textContent)).toContain(parent.title);
  expect(await current.getByRole("button", { name: panel("moveUp"), exact: true }).isDisabled()).toBe(true);
  expect(await current.getByRole("button", { name: panel("moveDown"), exact: true }).isEnabled()).toBe(true);
  expect(await readChildren()).toBe(expected);
}, scaleE2ETimeout(90_000));

async function openPage({ path, timezoneId }: { path: string; timezoneId?: string }): Promise<Page> {
  page = await openCmsWorkflowPage({ session, path, timezoneId, errors: pageErrors });
  return page;
}

async function siblingCount(slug: string): Promise<string> {
  return queryLocalD1({ sql: `select count(*) from cms_entry where collection = ${sqlStringLiteral(BLOG_COLLECTION_SLUG)} and slug = ${sqlStringLiteral(slug)};` });
}
