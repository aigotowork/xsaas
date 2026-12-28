import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { contentConfig } from "../../config/content-sources";
import { CMS_ENABLED } from "../../config/cms";
import { ADMIN_API_BASE_PATH, ADMIN_API_OPENAPI_PATH, API_DOCS_PATH, API_KEY_PREFIX_ADMIN, API_OPENAPI_SPEC_PATH, LLMS_TXT_PATH, MCP_DOCS_PATH, SESSION_COOKIE_NAME } from "../../config/constants";
import { DEFAULT_LOCALE } from "../../config/i18n/config";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { generateApiKey } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { expectAppPathname, expectAppRole, expectAppText, fetchAppPath, getAppCookie, loadAppFrame } from "./app-frame";
import { SEEDED_ADMIN_EMAIL, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";

const TEMPORARY_KEY_LIFETIME_SECONDS = 60;
const messages = await loadCatalog(DEFAULT_LOCALE);

test.runIf(!CMS_ENABLED)("refuses CMS administration and API routes to an authenticated administrator when CMS is disabled", async () => {
  await signInWithPassword({ email: SEEDED_ADMIN_EMAIL, password: SEEDED_USER_PASSWORD });
  const session = await getAppCookie(SESSION_COOKIE_NAME);
  expect(session).toBeTruthy();
  for (const pathname of ["/admin/cms", "/admin/cms/blog"]) {
    const response = await fetchAppPath(pathname, { redirect: "manual", headers: { Cookie: `${SESSION_COOKIE_NAME}=${session}` } });
    expect(response.status).toBe(404);
  }

  const key = await generateApiKey({ prefix: API_KEY_PREFIX_ADMIN });
  const id = `akey_${randomUUID()}`;
  const now = Math.floor(Date.now() / 1000);
  try {
    await queryLocalD1({ sql: `
      insert into api_key (id, createdAt, updatedAt, updateCounter, userId, teamId, name, keyHash, keyPrefix, last4, scopes, expiresAt)
      select ${sqlStringLiteral(id)}, ${now}, ${now}, 0, id, null, 'CMS capability E2E',
        ${sqlStringLiteral(key.hash)}, ${sqlStringLiteral(key.prefix)}, ${sqlStringLiteral(key.last4)},
        ${sqlStringLiteral(JSON.stringify(["admin:read"]))}, ${now + TEMPORARY_KEY_LIFETIME_SECONDS}
      from user where email = ${sqlStringLiteral(SEEDED_ADMIN_EMAIL)};
    ` });
    const headers = { Authorization: `Bearer ${key.secret}` };
    // A readable internal document proves the credential works before the missing CMS route is tested.
    const specification = await fetchAppPath(ADMIN_API_OPENAPI_PATH, { headers });
    expect(specification.status).toBe(200);
    const document = await specification.json() as { paths: Record<string, unknown> };
    expect(Object.keys(document.paths).some((pathname) => pathname.includes("/cms/"))).toBe(false);
    const response = await fetchAppPath(`${ADMIN_API_BASE_PATH}/cms/entries?collection=blog`, { headers });
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toMatch(/^application\/problem\+json\b/);
  } finally {
    await queryLocalD1({ sql: `delete from api_key where id = ${sqlStringLiteral(id)};` });
  }
});

test.runIf(!CMS_ENABLED)("keeps configured Blog, code Docs and machine discovery available without CMS", async () => {
  const blog = await fetchAppPath("/blog", { redirect: "manual" });
  expect(blog.status).toBe(contentConfig.collections.blog.enabled ? 200 : 404);
  if (contentConfig.collections.blog.enabled) {
    await loadAppFrame("/blog");
    await expectAppPathname("/blog");
    await expectAppRole("heading", messages.Blog.ListPage.title, { exact: true });
    if (contentConfig.collections.blog.sources.length === 0) {
      await expectAppText(messages.Blog.ListPage.empty, { exact: true });
    }
  }

  const docs = await fetchAppPath(API_DOCS_PATH);
  expect(docs.status).toBe(200);
  await loadAppFrame(API_DOCS_PATH);
  await expectAppRole("heading", messages.Client.Docs.ApiReference.title, { exact: true });
  const markdown = await fetchAppPath(`${API_DOCS_PATH}.md`);
  expect(markdown.status).toBe(200);
  expect(markdown.headers.get("content-type")).toMatch(/^text\/markdown\b/);
  expect(await markdown.text()).toContain(messages.Client.Docs.ApiReference.title);
  const llms = await fetchAppPath(LLMS_TXT_PATH);
  expect(llms.status).toBe(200);
  const index = await llms.text();
  for (const pathname of [API_DOCS_PATH, API_OPENAPI_SPEC_PATH, MCP_DOCS_PATH]) {
    expect(index).toContain(pathname);
  }
  const specification = await fetchAppPath(API_OPENAPI_SPEC_PATH);
  expect(specification.status).toBe(200);
  expect(await specification.json()).toMatchObject({ paths: expect.any(Object) });
  const sitemap = await fetchAppPath("/sitemap.xml");
  expect(sitemap.status).toBe(200);
  expect(sitemap.headers.get("content-type")).toMatch(/^application\/xml\b/);
});
