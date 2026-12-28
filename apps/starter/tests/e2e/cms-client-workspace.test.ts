/** @aiPurpose Verify client routing, shallow filters, draft protection and saved CMS data in the collection reference workspace. */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import type { Page } from "playwright";
import { cmsConfig, type CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import { CMS_ENABLED } from "@xsaas/app/config/cms.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { localizedCmsLabel } from "@xsaas/saas-server/modules/cms/configuration/localized-label.ts";
import { BLOG_COLLECTION_SLUG } from "@xsaas/saas-server/modules/content/blog-routing.ts";
import { scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { captureCmsWorkflowFailure, cmsWorkflowTimeout, createCmsWorkflowEntry, fillCmsWorkflowField, finishCmsWorkflowSession, openCmsWorkflowPage, selectCmsWorkflowOption, startCmsWorkflowSession, type CmsWorkflowSession } from "./cms-workflow-fixture";

let session: CmsWorkflowSession;
let page: Page | undefined;
let errors: string[] = [];
const collection = BLOG_COLLECTION_SLUG as CollectionsUnion;
const collectionPath = `/admin/cms/${collection}`;

beforeAll(async () => {
  if (CMS_ENABLED) {
    session = await startCmsWorkflowSession({ tag: "client-workspace" });
  }
});

afterEach(async ({ task }) => {
  try {
    if (page && task.result?.state === "fail") {
      await captureCmsWorkflowFailure({ page, name: task.name });
    }
  } finally {
    await page?.context().close();
    page = undefined;
    errors = [];
  }
});

afterAll(async () => {
  if (session) {
    await finishCmsWorkflowSession(session);
  }
});

test.runIf(CMS_ENABLED).each(ENABLED_LOCALES)("keeps filters and protects drafts during client navigation in %s", async (locale) => {
  const [t, labels] = await Promise.all([
    getTranslator({ locale, namespace: "Client.Admin.Cms" }),
    getTranslator({ locale, namespace: "Client.Admin.CmsLabels" }),
  ]);
  const entry = await createCmsWorkflowEntry({ session, label: `workspace-${locale}` });
  page = await openCmsWorkflowPage({ session, path: collectionPath, locale, errors });
  const current = page;
  await current.getByRole("link", { name: entry.title, exact: true }).waitFor();
  const navigation = await observeWorkspaceNavigation(current);
  await selectCmsWorkflowOption({ page: current, field: current.getByLabel(t("filterStatus"), { exact: true }), label: t("statusDraft") });
  await expect.poll(() => new URL(current.url()).searchParams.get("status")).toBe("draft");
  const singular = localizedCmsLabel({ label: cmsConfig.collections[collection].labels.singular, translate: labels });
  await current.getByRole("link", { name: t("createItem", { name: singular }), exact: true }).click();
  const title = current.getByLabel(t("titleRequiredLabel"), { exact: true });
  await fillCmsWorkflowField({ field: title, value: `${entry.title} unsaved` });
  await current.getByRole("button", { name: t("cancel"), exact: true }).click();
  const confirmation = current.getByRole("dialog", { name: t("confirmTitle"), exact: true });
  await confirmation.waitFor();
  await confirmation.getByRole("button", { name: t("cancel"), exact: true }).click();
  await confirmation.waitFor({ state: "hidden" });
  expect(await title.inputValue()).toBe(`${entry.title} unsaved`);

  await current.locator(`a[href="${localizedPathname({ pathname: "/admin/cms", locale })}"]`).first().click();
  await confirmation.waitFor();
  await confirmation.getByRole("button", { name: t("cancel"), exact: true }).click();
  await confirmation.waitFor({ state: "hidden" });
  expect(await title.inputValue()).toBe(`${entry.title} unsaved`);

  await current.goBack();
  await confirmation.waitFor();
  await confirmation.getByRole("button", { name: t("leaveEditor"), exact: true }).click();
  await current.getByRole("link", { name: entry.title, exact: true }).waitFor();
  expect(new URL(current.url()).searchParams.get("status")).toBe("draft");
  await current.goForward();
  await title.waitFor();
  expect(await title.inputValue()).toBe("");
  expect(await current.evaluate(() => document.documentElement.dataset.cmsWorkspaceDocument)).toBe(navigation.documentId);
  expect(navigation.frameworkRequests).toEqual([]);
  expect(errors).toEqual([]);
}, scaleE2ETimeout(60_000));

test.runIf(CMS_ENABLED)("creates and updates through client routes, then restores the saved entry on refresh", async () => {
  const t = await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Admin.Cms" });
  page = await openCmsWorkflowPage({ session, path: `${collectionPath}/new`, errors });
  const current = page;
  const title = current.getByLabel(t("titleRequiredLabel"), { exact: true });
  await title.waitFor();
  const navigation = await observeWorkspaceNavigation(current);
  const name = `CMS workspace ${randomUUID()}`;
  await fillCmsWorkflowField({ field: title, value: name });
  await current.getByRole("button", { name: t("saveDraft"), exact: true }).click();
  await expect.poll(() => new URL(current.url()).pathname.endsWith("/new"), { timeout: cmsWorkflowTimeout }).toBe(false);
  const entryId = new URL(current.url()).pathname.split("/").at(-1)!;
  await expect.poll(() => title.inputValue(), { timeout: cmsWorkflowTimeout }).toBe(name);
  const updated = `${name} updated`;
  await fillCmsWorkflowField({ field: title, value: updated });
  await current.getByRole("button", { name: t("saveDraft"), exact: true }).click();
  await current.getByText(t("entryUpdated"), { exact: true }).waitFor();
  await expect.poll(() => queryLocalD1({ sql: `select title from cms_entry where id = ${sqlStringLiteral(entryId)};` }), { timeout: cmsWorkflowTimeout }).toBe(updated);
  await current.getByRole("button", { name: t("cancel"), exact: true }).click();
  await current.getByRole("link", { name: updated, exact: true }).waitFor();
  const confirmation = current.getByRole("dialog", { name: t("confirmTitle"), exact: true });
  expect(await confirmation.count()).toBe(0);
  expect(await current.evaluate(() => document.documentElement.dataset.cmsWorkspaceDocument)).toBe(navigation.documentId);
  expect(navigation.frameworkRequests).toEqual([]);
  expect(errors).toEqual([]);

  await current.getByRole("link", { name: updated, exact: true }).click();
  await title.waitFor();
  const unsaved = `${updated} uncommitted`;
  await fillCmsWorkflowField({ field: title, value: unsaved });
  await current.getByRole("button", { name: t("cancel"), exact: true }).click();
  await confirmation.waitFor();
  await confirmation.getByRole("button", { name: t("cancel"), exact: true }).click();
  await confirmation.waitFor({ state: "hidden" });
  expect(await title.inputValue()).toBe(unsaved);
  expect(await queryLocalD1({ sql: `select title from cms_entry where id = ${sqlStringLiteral(entryId)};` })).toBe(updated);
  expect(await current.evaluate(() => document.documentElement.dataset.cmsWorkspaceDocument)).toBe(navigation.documentId);
  expect(navigation.frameworkRequests).toEqual([]);
  await fillCmsWorkflowField({ field: title, value: updated });
  await current.reload();
  await expect.poll(() => title.inputValue(), { timeout: cmsWorkflowTimeout }).toBe(updated);
  expect(new URL(current.url()).pathname).toBe(localizedPathname({ pathname: `${collectionPath}/${entryId}`, locale: DEFAULT_LOCALE }));
  expect(errors).toEqual([]);
}, scaleE2ETimeout(60_000));

async function observeWorkspaceNavigation(current: Page) {
  const frameworkRequests: string[] = [];
  const documentId = await current.evaluate(() => {
    const id = crypto.randomUUID();
    document.documentElement.dataset.cmsWorkspaceDocument = id;
    return id;
  });
  current.on("request", (request) => {
    if (request.method() !== "GET") {
      return;
    }
    const url = new URL(request.url());
    const headers = request.headers();
    if (request.isNavigationRequest() || (url.pathname.includes(collectionPath) &&
      (headers.rsc === "1" || headers.accept?.includes("text/x-component") || url.searchParams.has("_rsc") || url.pathname.endsWith(".rsc")))) {
      frameworkRequests.push(request.url());
    }
  });
  return { frameworkRequests, documentId };
}
