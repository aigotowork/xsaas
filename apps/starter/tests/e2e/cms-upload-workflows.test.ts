/** @aiPurpose Exercise real image uploads, partial recovery, cancellation and persisted media selection with owned fixtures. */
import { deepStrictEqual } from "node:assert";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import type { Page, Request, Route } from "playwright";

import { CMS_ENABLED } from "@xsaas/app/config/cms.ts";
import { CMS_IMAGES_API_ROUTE } from "@xsaas/app/config/constants.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { clickHydratedLocator } from "./app-frame";
import { scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { captureCmsWorkflowFailure, cmsWorkflowTimeout, createCmsWorkflowEntry, fillCmsWorkflowField, finishCmsWorkflowSession, openCmsWorkflowPage, startCmsWorkflowSession, type CmsWorkflowSession } from "./cms-workflow-fixture";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWNQSX79H4QZYAwAUcQJxZw+vakAAAAASUVORK5CYII=", "base64");
const [cms, editor, media] = await Promise.all([
  getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Admin.Cms" }),
  getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Admin.Editor" }),
  getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Admin.CmsTools.Media" }),
]);
let session: CmsWorkflowSession;
let page: Page | undefined;
let pageErrors: string[] = [];

beforeAll(async () => {
  if (CMS_ENABLED) {
    session = await startCmsWorkflowSession({ tag: "uploads" });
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

test.runIf(CMS_ENABLED)("uploads a successful file beside a failed file, retries it and persists library selection", async () => {
  const entry = await createCmsWorkflowEntry({ session, label: "upload recovery" });
  page = await openCmsWorkflowPage({ session, path: entry.path, errors: pageErrors });
  const current = page;
  const goodName = `cms-acceptance-good-${randomUUID()}.png`;
  const retryName = `cms-acceptance-retry-${randomUUID()}.png`;
  let failures = 0;
  const failOnce = async (route: Route) => {
    if (isFileRequest({ request: route.request(), fileName: retryName }) && failures === 0) {
      failures += 1;
      await route.fulfill({ status: 503, contentType: "text/plain", body: "Synthetic CMS acceptance upload interruption" });
    } else {
      await route.continue();
    }
  };
  await current.route("**/*", failOnce);
  try {
    await clickHydratedLocator(current.getByRole("button", { name: editor("addImage"), exact: true }));
    const upload = current.locator(".tiptap-image-upload");
    await upload.locator('input[type="file"]').setInputFiles([
      { name: goodName, mimeType: "image/png", buffer: png },
      { name: retryName, mimeType: "image/png", buffer: png },
    ]);
    await upload.getByRole("button", { name: editor("retryUpload"), exact: true }).waitFor();
    expect(failures).toBe(1);
    await expect.poll(() => mediaCount(goodName), { timeout: cmsWorkflowTimeout }).toBe("1");
    expect(await mediaCount(retryName)).toBe("0");
    await expect.poll(() => current.locator('.tiptap[contenteditable="true"] img').count(), { timeout: cmsWorkflowTimeout }).toBe(1);
    await upload.getByTitle(retryName, { exact: true }).waitFor();
    await clickHydratedLocator(upload.getByRole("button", { name: editor("retryUpload"), exact: true }));
    await expect.poll(() => mediaCount(retryName), { timeout: cmsWorkflowTimeout }).toBe("1");
    await upload.waitFor({ state: "detached" });
    await expect.poll(() => current.locator('.tiptap[contenteditable="true"] img').count(), { timeout: cmsWorkflowTimeout }).toBe(2);
  } finally {
    await current.unroute("**/*", failOnce);
  }

  const mediaRow = await queryLocalD1({ sql: `select id, bucketKey from cms_media where fileName = ${sqlStringLiteral(goodName)} and uploadedBy in (select id from user where email = ${sqlStringLiteral(session.email)});` });
  const [mediaId, bucketKey] = mediaRow.split("|");
  expect(mediaId).toBeTruthy();
  const uploaded = await current.request.get(`${CMS_IMAGES_API_ROUTE}/${bucketKey}`);
  expect(uploaded.status()).toBe(200);
  expect(await uploaded.body()).toEqual(png);
  await uploaded.dispose();

  await clickHydratedLocator(current.getByRole("button", { name: cms("chooseMediaLibrary"), exact: true }));
  const library = current.getByRole("dialog", { name: cms("selectFeaturedImage"), exact: true });
  await fillCmsWorkflowField({ field: library.getByRole("textbox", { name: editor("searchMedia"), exact: true }), value: goodName });
  await clickHydratedLocator(library.getByRole("button", { name: goodName, exact: true }));
  await library.waitFor({ state: "hidden" });
  await clickHydratedLocator(current.getByRole("button", { name: cms("saveDraft"), exact: true }));
  await expect.poll(() => queryLocalD1({ sql: `select featuredImageId from cms_entry where id = ${sqlStringLiteral(entry.id)};` }), { timeout: cmsWorkflowTimeout }).toBe(mediaId);
  await current.getByText(cms("entryUpdated"), { exact: true }).waitFor();
  const content = await queryLocalD1({ sql: `select content from cms_entry where id = ${sqlStringLiteral(entry.id)};` });
  expect(content).toContain(bucketKey);
  const retryKey = await queryLocalD1({ sql: `select bucketKey from cms_media where fileName = ${sqlStringLiteral(retryName)};` });
  expect(content).toContain(retryKey);
  expect(await queryLocalD1({ sql: `select count(distinct mediaId) from cms_entry_media where entryId = ${sqlStringLiteral(entry.id)};` })).toBe("2");
  await current.reload();
  await current.getByRole("button", { name: cms("removeImage"), exact: true }).waitFor();
  expect(await current.getByRole("img", { name: cms("featuredImageAlt"), exact: true }).getAttribute("src")).toContain(bucketKey);
  await expect.poll(() => current.locator('.tiptap[contenteditable="true"] img').count(), { timeout: cmsWorkflowTimeout }).toBe(2);
  expect(await queryLocalD1({ sql: `select featuredImageId from cms_entry where id = ${sqlStringLiteral(entry.id)};` })).toBe(mediaId);

  await current.goto(new URL(localizedPathname({ pathname: "/admin/cms/media", locale: DEFAULT_LOCALE }), current.url()).href);
  const row = current.getByRole("row").filter({ has: current.getByRole("link", { name: goodName, exact: true }) });
  expect(await row.getByRole("button", { name: media("deleteTooltip"), exact: true }).isDisabled()).toBe(true);
}, scaleE2ETimeout(120_000));

test.runIf(CMS_ENABLED)("rejects invalid image bytes and ignores a successful completion after local cancellation", async () => {
  const entry = await createCmsWorkflowEntry({ session, label: "upload cancellation" });
  page = await openCmsWorkflowPage({ session, path: entry.path, errors: pageErrors });
  const current = page;
  const invalidName = `cms-acceptance-invalid-${randomUUID()}.png`;
  await clickHydratedLocator(current.getByRole("button", { name: editor("addImage"), exact: true }));
  const upload = current.locator(".tiptap-image-upload");
  await upload.locator('input[type="file"]').setInputFiles({ name: invalidName, mimeType: "image/png", buffer: Buffer.from("Synthetic test data: these bytes do not encode an image.") });
  await upload.getByRole("button", { name: editor("retryUpload"), exact: true }).waitFor();
  expect(await mediaCount(invalidName)).toBe("0");
  expect(await current.locator('.tiptap[contenteditable="true"] img').count()).toBe(0);
  await clickHydratedLocator(upload.getByRole("button", { name: editor("clearAll"), exact: true }));
  await upload.locator(".tiptap-upload-file").waitFor({ state: "detached" });

  const cancelName = `cms-acceptance-cancel-${randomUUID()}.png`;
  let releaseUpload: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => { releaseUpload = resolve; });
  let pending = false;
  let uploadResponseFinished = false;
  const holdUpload = async (route: Route) => {
    if (isFileRequest({ request: route.request(), fileName: cancelName })) {
      pending = true;
      await gate;
      const response = await route.fetch();
      await route.fulfill({ response });
      uploadResponseFinished = true;
      return;
    }
    await route.continue();
  };
  await current.route("**/*", holdUpload);
  try {
    const responseFinished = current.waitForResponse((response) => isFileRequest({ request: response.request(), fileName: cancelName }));
    await upload.locator('input[type="file"]').setInputFiles({ name: cancelName, mimeType: "image/png", buffer: png });
    await expect.poll(() => pending, { timeout: cmsWorkflowTimeout }).toBe(true);
    await upload.getByTitle(cancelName, { exact: true }).waitFor();
    await clickHydratedLocator(upload.getByRole("button", { name: editor("clearAll"), exact: true }));
    await upload.locator(".tiptap-upload-file").waitFor({ state: "detached" });
    releaseUpload();
    // The action can finish writing R2 after local cancellation; its result must not enter the document.
    await expect.poll(() => mediaCount(cancelName), { timeout: cmsWorkflowTimeout }).toBe("1");
    await expect.poll(() => uploadResponseFinished, { timeout: cmsWorkflowTimeout }).toBe(true);
    await (await responseFinished).finished();
    const retryControl = upload.getByRole("button", { name: editor("chooseLibrary"), exact: true });
    await expect.poll(() => retryControl.isEnabled(), { timeout: cmsWorkflowTimeout }).toBe(true);
    await clickHydratedLocator(retryControl);
    const library = current.getByRole("dialog", { name: editor("mediaLibrary"), exact: true });
    await library.getByRole("textbox", { name: editor("searchMedia"), exact: true }).waitFor();
    await clickHydratedLocator(library.getByRole("button", { name: editor("cancel"), exact: true }));
    await library.waitFor({ state: "hidden" });
    expect(await current.locator('.tiptap[contenteditable="true"] img').count()).toBe(0);
  } finally {
    releaseUpload();
    await current.unroute("**/*", holdUpload);
  }
  await clickHydratedLocator(current.getByRole("button", { name: cms("saveDraft"), exact: true }));
  await current.getByText(cms("entryUpdated"), { exact: true }).waitFor();
  const cancelKey = await queryLocalD1({ sql: `select bucketKey from cms_media where fileName = ${sqlStringLiteral(cancelName)};` });
  const content = await queryLocalD1({ sql: `select content from cms_entry where id = ${sqlStringLiteral(entry.id)};` });
  expect(cancelKey.length).toBeGreaterThan(0);
  expect(content).not.toContain(cancelKey);
  expect(await queryLocalD1({ sql: `select count(*) from cms_entry_media where entryId = ${sqlStringLiteral(entry.id)};` })).toBe("0");
  await current.reload();
  await current.getByRole("button", { name: cms("saveDraft"), exact: true }).waitFor();
  await current.locator('.tiptap[contenteditable="true"]').waitFor();
  expect(await current.locator('.tiptap[contenteditable="true"] img').count()).toBe(0);
}, scaleE2ETimeout(90_000));

function isFileRequest({ request, fileName }: { request: Request; fileName: string }): boolean {
  return request.method() === "POST" && Boolean(request.postDataBuffer()?.includes(Buffer.from(fileName)));
}

async function mediaCount(fileName: string): Promise<string> {
  return queryLocalD1({ sql: `select count(*) from cms_media where fileName = ${sqlStringLiteral(fileName)} and uploadedBy in (select id from user where email = ${sqlStringLiteral(session.email)});` });
}
