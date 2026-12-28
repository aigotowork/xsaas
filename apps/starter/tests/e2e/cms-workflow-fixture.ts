/** @aiPurpose Supply isolated CMS entries, browser contexts and real media cleanup for supplementary acceptance. */
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "playwright";
import { expect, vi } from "vitest";

import { cmsNavigationKeys } from "@xsaas/app/config/cms-collections.ts";
import { CMS_IMAGES_API_ROUTE, SESSION_COOKIE_NAME } from "@xsaas/app/config/constants.ts";
import { DEFAULT_LOCALE, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { BLOG_COLLECTION_SLUG } from "@xsaas/saas-server/modules/content/blog-routing.ts";
import { clickHydratedLocator } from "./app-frame";
import { createVerifiedUserInLocalD1, SEEDED_USER_PASSWORD } from "./auth-helpers";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";

export const cmsWorkflowTimeout = scaleE2ETimeout(12_000);
const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
const INITIAL_PAGE_ERROR_LIMIT = 20;
const INITIAL_PAGE_ERROR_TEXT_LIMIT = 2_000;
const INITIAL_PAGE_ARIA_TEXT_LIMIT = 20_000;

/** @aiPurpose Authenticate a unique fixture administrator. @aiUsage Close this session after its tests to remove only owned records and media. */
export async function startCmsWorkflowSession({ tag }: { tag: string }): Promise<CmsWorkflowSession> {
  const email = `cms-${tag}-${randomUUID()}@example.com`;
  await createVerifiedUserInLocalD1({ email, role: "admin", idPrefix: "usr_cms_workflow" });
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ baseURL: baseUrl });
    try {
      const response = await context.request.post("/api/auth/sign-in/email", {
        headers: { Origin: new URL(baseUrl).origin },
        data: { email, password: SEEDED_USER_PASSWORD },
      });
      if (!response.ok()) {
        throw new Error(`CMS fixture sign-in failed (HTTP ${response.status()}).`);
      }
      const storageState = await context.storageState();
      if (!storageState.cookies.some((cookie) => cookie.name === SESSION_COOKIE_NAME)) {
        throw new Error("Expected a native CMS fixture session cookie.");
      }
      return { email, storageState, browser, navigationIds: [] };
    } finally {
      await context.close();
    }
  } catch (error) {
    await browser.close();
    throw error;
  }
}

/** @aiPurpose Open an independently configured CMS browser context. @aiUsage Close page.context() after each case; all measurements use the returned page. */
export async function openCmsWorkflowPage({
  session, path, locale = DEFAULT_LOCALE, width = 1440, theme = "light", timezoneId = "UTC", errors,
}: {
  session: CmsWorkflowSession;
  path: string;
  locale?: Locale;
  width?: number;
  theme?: "light" | "dark";
  timezoneId?: string;
  errors?: string[];
}): Promise<Page> {
  const context = await session.browser.newContext({ baseURL: baseUrl, viewport: { width, height: 1000 }, timezoneId, colorScheme: theme, storageState: session.storageState });
  await context.addInitScript((value) => localStorage.setItem("theme", value), theme);
  const page = await context.newPage();
  const initialErrors: string[] = [];
  function recordInitialError(description: string): void {
    if (initialErrors.length === INITIAL_PAGE_ERROR_LIMIT) {
      initialErrors.shift();
    }
    initialErrors.push(description.slice(0, INITIAL_PAGE_ERROR_TEXT_LIMIT));
  }
  page.on("pageerror", (error) => {
    errors?.push(error.message);
    recordInitialError(error.message);
  });
  page.on("console", (message) => {
    if (message.type() === "error") {
      recordInitialError(message.text());
    }
  });
  page.setDefaultTimeout(cmsWorkflowTimeout);
  try {
    await page.goto(new URL(localizedPathname({ pathname: path, locale }), baseUrl).href);
    // Client workspaces mount their screen after the server shell and route loader have completed.
    await page.getByRole("main").getByRole("heading", { level: 1 }).waitFor();
    return page;
  } catch (error) {
    try {
      console.info("[CMS initial page diagnostics]", JSON.stringify({
        observedAt: new Date().toISOString(),
        requestedPath: path,
        locale,
        url: page.url(),
        errors: initialErrors,
      }));
      console.info("[CMS initial page ARIA]", (await page.locator("body").ariaSnapshot()).slice(0, INITIAL_PAGE_ARIA_TEXT_LIMIT));
    } catch {
      console.info("[CMS initial page diagnostics] unavailable", page.url());
    }
    await context.close().catch(() => console.info("[CMS initial page diagnostics] context cleanup failed"));
    throw error;
  }
}

/** @aiPurpose Insert a clearly synthetic draft without touching seeded content. @aiUsage Exercise all subsequent state transitions through the genuine editor. */
export async function createCmsWorkflowEntry({ session, label }: { session: CmsWorkflowSession; label: string }): Promise<CmsWorkflowEntry> {
  const id = `cms_ent_workflow_${randomUUID()}`;
  const slug = `cms-workflow-${randomUUID()}`;
  const title = `CMS acceptance ${label} ${slug}`;
  const body = `Isolated CMS acceptance body ${slug}`;
  const createdAt = Math.floor(Date.now() / 1000);
  const content = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: body }] }] };
  await queryLocalD1({ sql: `
    insert into cms_entry (
      id, createdAt, updatedAt, updateCounter, collection, title, content, fields, slug,
      seoDescription, status, createdBy, locale
    ) select ${sqlStringLiteral(id)}, ${createdAt}, ${createdAt}, 0, ${sqlStringLiteral(BLOG_COLLECTION_SLUG)},
      ${sqlStringLiteral(title)}, ${sqlStringLiteral(JSON.stringify(content))}, '{}', ${sqlStringLiteral(slug)},
      ${sqlStringLiteral(body)}, 'draft', id, ${sqlStringLiteral(DEFAULT_LOCALE)}
      from user where email = ${sqlStringLiteral(session.email)};
  ` });
  return { id, slug, title, body, path: `/admin/cms/${BLOG_COLLECTION_SLUG}/${id}` };
}

/** @aiPurpose Append isolated navigation groups without replacing seed content. @aiUsage Move only these returned IDs; session cleanup removes them. */
export async function createCmsWorkflowNavigation({ session, names }: { session: CmsWorkflowSession; names: string[] }) {
  const key = cmsNavigationKeys[0];
  const token = randomUUID();
  const rootOrder = Number(await queryLocalD1({ sql: `select coalesce(max(sortOrder), -1) + 1 from cms_navigation_item where navigationKey = ${sqlStringLiteral(key)} and parentId is null;` }));
  const nodes = names.map((name) => ({ id: `cms_nav_workflow_${randomUUID()}`, title: `CMS acceptance ${name} ${token}` }));
  session.navigationIds.push(...nodes.map((node) => node.id));
  for (const [index, node] of nodes.entries()) {
    await queryLocalD1({ sql: `insert into cms_navigation_item (id, createdAt, updatedAt, updateCounter, navigationKey, parentId, nodeType, title, sortOrder)
      values (${sqlStringLiteral(node.id)}, 1, 1, 0, ${sqlStringLiteral(key)}, null, 'group', ${sqlStringLiteral(node.title)}, ${rootOrder + index});` });
  }
  return { key, nodes };
}

/** @aiPurpose Fill after React ownership is attached. @aiUsage Supply the genuine labeled input, including native datetime-local fields. */
export async function fillCmsWorkflowField({ field, value }: { field: Locator; value: string }): Promise<void> {
  await clickHydratedLocator(field);
  await field.fill(value);
  await expect.poll(() => field.inputValue(), { timeout: cmsWorkflowTimeout }).toBe(value);
}

/** @aiPurpose Choose a visible native AntD option. @aiUsage Pass its exact combobox; open the hydrated wrapper and use native focus/keyboard before searching. */
export async function selectCmsWorkflowOption({ page, field, label, search = false }: {
  page: Page; field: Locator; label: string; search?: boolean;
}): Promise<void> {
  await clickHydratedLocator(page.locator(".ant-select").filter({ has: field }));
  await field.focus();
  await field.press("ArrowDown");
  if (search) {
    await field.fill(label);
  }
  await clickHydratedLocator(page.locator(".ant-select-dropdown:visible").getByTitle(label, { exact: true }));
  await page.locator(".ant-select-dropdown:visible").waitFor({ state: "hidden", timeout: cmsWorkflowTimeout });
}

/** @aiPurpose Retain actual failed UI state. @aiUsage Invoke before closing the failed case's context. */
export async function captureCmsWorkflowFailure({ page, name }: { page: Page; name: string }): Promise<void> {
  await mkdir("tmp/e2e/cms-workflows", { recursive: true });
  const stem = `tmp/e2e/cms-workflows/${name.replace(/[^a-zA-Z0-9-]/g, "-")}`;
  await page.screenshot({ path: `${stem}.png`, fullPage: true });
  await writeFile(`${stem}.aria.txt`, await page.locator("body").ariaSnapshot());
}

/** @aiPurpose Remove owned content and uploaded objects through the real deletion service. @aiUsage Call after cases; media cleanup intentionally fails if a referenced upload remains. */
export async function finishCmsWorkflowSession(session: CmsWorkflowSession): Promise<void> {
  try {
    if (session.navigationIds.length > 0) {
      await queryLocalD1({ sql: `delete from cms_navigation_item where id in (${session.navigationIds.map(sqlStringLiteral).join(",")});` });
    }
    await queryLocalD1({ sql: `delete from cms_entry where createdBy in (select id from user where email = ${sqlStringLiteral(session.email)});` });
    const mediaRows = await queryLocalD1({ sql: `
      select id, fileName, bucketKey from cms_media where uploadedBy in
        (select id from user where email = ${sqlStringLiteral(session.email)}) order by createdAt desc, id;
    ` });
    if (mediaRows) {
      const messages = await loadCatalog(DEFAULT_LOCALE);
      const copy = messages.Client.Admin.CmsTools.Media;
      const page = await openCmsWorkflowPage({ session, path: "/admin/cms/media" });
      try {
        for (const line of mediaRows.split("\n")) {
          const [id, fileName, bucketKey] = line.split("|");
          await page.goto(new URL(localizedPathname({ pathname: "/admin/cms/media", locale: DEFAULT_LOCALE }), baseUrl).href);
          const row = page.getByRole("row").filter({ has: page.getByRole("link", { name: fileName, exact: true }) });
          await clickHydratedLocator(row.getByRole("button", { name: copy.deleteTooltip, exact: true }));
          const dialog = page.getByRole("dialog", { name: copy.deleteTitle, exact: true });
          await clickHydratedLocator(dialog.getByRole("button", { name: copy.delete, exact: true }));
          await vi.waitFor(async () => {
            const count = await queryLocalD1({ sql: `select count(*) from cms_media where id = ${sqlStringLiteral(id)};` });
            if (count !== "0") {
              throw new Error(`Media cleanup still has ${count} rows for ${id}`);
            }
          }, { timeout: cmsWorkflowTimeout });
          await dialog.waitFor({ state: "hidden", timeout: cmsWorkflowTimeout });
          const deletedImage = await page.request.get(`${CMS_IMAGES_API_ROUTE}/${bucketKey}`);
          expect(deletedImage.status()).toBe(404);
          await deletedImage.dispose();
        }
      } finally {
        await page.context().close();
      }
    }
    await queryLocalD1({ sql: `delete from team_membership where teamId in (select id from team where personalOwnerId in (select id from user where email = ${sqlStringLiteral(session.email)}));` });
    await queryLocalD1({ sql: `delete from team where personalOwnerId in (select id from user where email = ${sqlStringLiteral(session.email)});` });
    await queryLocalD1({ sql: `delete from user where email = ${sqlStringLiteral(session.email)};` });
  } finally {
    await session.browser.close();
  }
}

export interface CmsWorkflowSession {
  browser: Browser;
  storageState: Awaited<ReturnType<BrowserContext["storageState"]>>;
  email: string;
  navigationIds: string[];
}

interface CmsWorkflowEntry {
  id: string;
  slug: string;
  title: string;
  body: string;
  path: string;
}
