import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ContractRouterClient } from "@orpc/contract";
import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, expect, test } from "vitest";
import { SITE_NAME } from "@xsaas/app/config/constants.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { clientExampleMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { exampleContract } from "@xsaas/app/contracts/library.ts";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";

const baseURL = getE2ERuntimeEnv().E2E_BASE_URL;
const operationPath = `${BROWSER_RPC_BASE_PATH}/listExampleArticles`;
let browser: Browser;

beforeAll(async () => {
  browser = await chromium.launch({ headless: true });
});

afterAll(async () => {
  await browser?.close();
});

test.each(["library/preview", "admin/publications"])("%s preserves the public preview task through direct navigation and reload", async (workspace) => {
  const [t, publication] = await Promise.all([
    getMessages({ locale: DEFAULT_LOCALE, module: clientExampleMessages }),
    readPublishedArticles(),
  ]);
  expect(publication.observedAt).toBeInstanceOf(Date);
  expect(publication.articles.map((article) => article.id)).toEqual(["field-notes"]);
  const article = publication.articles[0];
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  page.setDefaultTimeout(scaleE2ETimeout(10_000));
  const errors: string[] = [];
  const frameworkReads: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (request.headers().rsc === "1" || url.searchParams.has("_rsc")) {
      frameworkReads.push(url.pathname);
    }
  });
  try {
    const arrived = page.waitForResponse((response) => new URL(response.url()).pathname === operationPath && response.request().method() === "POST");
    const document = await page.goto(`/${workspace}?source=direct`, { waitUntil: "domcontentloaded" });
    expect(document?.status()).toBe(200);
    expect((await arrived).status()).toBe(200);
    const articleLink = page.getByRole("link", { name: article.title, exact: true });
    await articleLink.waitFor();
    expect(await articleLink.getAttribute("href")).toBe(article.pathname);
    const time = page.locator("time");
    const beforeRefresh = await time.getAttribute("datetime");
    expect(Number.isFinite(Date.parse(beforeRefresh ?? ""))).toBe(true);
    const refreshed = page.waitForResponse((response) => new URL(response.url()).pathname === operationPath && response.request().method() === "POST");
    await page.getByRole("button", { name: t.refresh(), exact: true }).click();
    expect((await refreshed).status()).toBe(200);
    await expect.poll(() => time.getAttribute("datetime")).not.toBe(beforeRefresh);
    expect(await page.getByRole("alert").count()).toBe(0);
    expect(frameworkReads).toEqual([]);
    expect(new URL(page.url()).pathname).toBe("/library/preview");
    if (workspace === "library/preview") {
      expect(new URL(page.url()).searchParams.get("source")).toBe("direct");
    }

    const reloaded = page.waitForResponse((response) => new URL(response.url()).pathname === operationPath && response.request().method() === "POST");
    expect((await page.reload({ waitUntil: "domcontentloaded" }))?.status()).toBe(200);
    expect((await reloaded).status()).toBe(200);
    await articleLink.waitFor();
    await articleLink.click();
    await page.getByRole("heading", { name: article.title, exact: true }).waitFor();
    expect(new URL(page.url()).pathname).toBe(article.pathname);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
}, scaleE2ETimeout(60_000));

test("the public host renders the same native publication without JavaScript and keeps drafts unavailable", async () => {
  const publication = await readPublishedArticles();
  const article = publication.articles[0];
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    expect((await page.goto("/", { waitUntil: "domcontentloaded" }))?.status()).toBe(200);
    await page.getByRole("heading", { name: SITE_NAME, exact: true }).waitFor();
    await page.getByRole("link", { name: article.title, exact: true }).click();
    await page.getByRole("heading", { name: article.title, exact: true }).waitFor();
    for (const pathname of ["/docs/unpublished", "/docs/missing"]) {
      const response = await context.request.get(pathname);
      expect({ pathname, status: response.status() }).toEqual({ pathname, status: 404 });
    }
  } finally {
    await context.close();
  }
});

function readPublishedArticles() {
  const client: ContractRouterClient<typeof exampleContract> = createORPCClient(new RPCLink({
    url: `${baseURL}${BROWSER_RPC_BASE_PATH}`,
    fetch(input, init) {
      const request = new Request(input, init);
      request.headers.set("origin", new URL(baseURL).origin);
      return fetch(request);
    },
  }));
  return client.listExampleArticles({});
}
