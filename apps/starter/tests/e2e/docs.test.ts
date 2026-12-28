import { expect, test } from "vitest";
import { chromium } from "playwright";
import { clickAppRole, clickHydratedLocator, expectAppPathname, expectAppRole, expectAppText, expectAppTextHidden, fetchAppPath, fillAppPlaceholder, getAppCurrentUrl, loadAppFrame } from "./app-frame";
import { API_AUTH_DOCS_PATH, API_CATALOG_PATH, API_DOCS_PATH, API_ERRORS_DOCS_PATH, API_OPENAPI_SPEC_PATH, HTML_DISCOVERY_RELATIONS, LLMS_TXT_PATH, MCP_DOCS_PATH, MCP_PATH, SITE_NAME } from "../../config/constants";
import { DEFAULT_LOCALE } from "../../config/i18n/config";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { apiOperationPathname } from "@xsaas/saas-server/runtime/operation/reference-paths.ts";
import { parseMarkdownPagePath } from "@xsaas/saas-server/modules/content/representations/page-paths.ts";
import { contentContract } from "@xsaas/saas-server/contracts/public/content.ts";
import { isCmsFixtureSelected, SEEDED_AUTH_DOCS_ENTRY, SEEDED_DOCS_ENTRY, SEEDED_DOCS_ENTRY_PATH, SEEDED_DOCS_REDIRECT_FROM_PATH } from "./seed-fixtures";
import { escapeRegExp } from "@xsaas/saas-server/runtime/utils/escape-regexp.ts";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { completeBrowserResponse, observeBrowserResponseBodies } from "./browser-response";

const DOCS_SEARCH_API_PATH = contentContract.searchPublicDocs["~orpc"].route.path ?? "";
const seededDocsSelected = isCmsFixtureSelected({ collection: "docs", pathname: SEEDED_DOCS_ENTRY_PATH });
const seededDocsGroupPath = `/docs/${SEEDED_DOCS_ENTRY.categorySlug}`;
const seededDocsGroupSelected = isCmsFixtureSelected({ collection: "docs", pathname: seededDocsGroupPath });
const defaultMessages = await loadCatalog(DEFAULT_LOCALE);

/** Every `<link>` element of one relation, whatever order the renderer writes its attributes. */
function discoveryLinkPattern(rel: string): RegExp {
  return new RegExp(`<link[^>]+rel="${escapeRegExp(rel)}"[^>]*>`, "g");
}

/** Every question the landing accordion renders, read from the catalog rather than restated here. */
function faqQuestions(messages: typeof defaultMessages): string[] {
  return Object.values(messages.Landing.Faq).flatMap((entry) =>
    typeof entry === "object" && "question" in entry ? [entry.question] : [],
  );
}

test.runIf(seededDocsSelected)("renders seeded docs navigation content from fresh D1 state", async () => {
  await loadAppFrame(SEEDED_DOCS_ENTRY_PATH);

  await expectAppRole("heading", SEEDED_DOCS_ENTRY.title, { exact: true });
  await expectAppText(SEEDED_DOCS_ENTRY.introText);
});

test("serves the Docs root as a navigation page for content and code references", async () => {
  const response = await fetchAppPath("/docs", { redirect: "manual" });
  expect(response.status).toBe(200);
  expect(response.headers.get("location")).toBeNull();
  await loadAppFrame("/docs");

  await expectAppPathname("/docs");
  await expectAppRole("heading", defaultMessages.Client.Docs.Navigation.heading, { exact: true });
  for (const label of [defaultMessages.Client.Docs.Navigation.apiReference, defaultMessages.Client.Docs.Navigation.authGuide, defaultMessages.Client.Docs.Navigation.mcpGuide]) {
    await expectAppRole("link", label);
  }
  if (seededDocsGroupSelected) {
    await expectAppRole("link", SEEDED_DOCS_ENTRY.categoryTitle);
    await clickAppRole("link", SEEDED_DOCS_ENTRY.categoryTitle, { exact: true });
    await expectAppPathname(seededDocsGroupPath);
    await expectAppRole("heading", SEEDED_DOCS_ENTRY.categoryTitle, { exact: true });

    const groupResponse = await fetchAppPath(seededDocsGroupPath, { redirect: "manual" });
    expect(groupResponse.status).toBe(200);
    expect(groupResponse.headers.get("location")).toBeNull();

    if (seededDocsSelected) {
      await expectAppRole("link", SEEDED_DOCS_ENTRY.title, { exact: true });
      await clickAppRole("link", SEEDED_DOCS_ENTRY.title, { exact: true });
      await expectAppPathname(SEEDED_DOCS_ENTRY_PATH);
      await expectAppRole("heading", SEEDED_DOCS_ENTRY.title, { exact: true });
      await expectAppText(SEEDED_DOCS_ENTRY.introText);
    }
  }
});

test.runIf(seededDocsSelected)("honors seeded docs navigation redirects", async () => {
  await loadAppFrame(SEEDED_DOCS_REDIRECT_FROM_PATH);

  await expectAppPathname(SEEDED_DOCS_ENTRY_PATH);
  await expectAppRole("heading", SEEDED_DOCS_ENTRY.title, { exact: true });
});

test.runIf(seededDocsSelected)("serves a docs page as markdown at its .md URL", async () => {
  const response = await fetchAppPath(`${SEEDED_DOCS_ENTRY_PATH}.md`, { redirect: "manual" });

  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toMatch(/^text\/markdown\b/);
  expect(response.headers.get("link")).toContain(`${LLMS_TXT_PATH}>; rel="describedby"`);
  await expect(response.text()).resolves.toContain(SEEDED_DOCS_ENTRY.listItemText);
});

// The Worker stamps every discovery relation on a `text/html` response, and the shell repeats the
// same set in the DOM for agents that read markup instead of headers. React must hoist that one
// copy into `<head>` during the server render, so the slice below is where the only match may
// appear. The set comes from the shared list, so a relation dropped from either channel fails here.
test("advertises the API Markdown page and every discovery relation in HTML and HTTP links", async () => {
  const response = await fetchAppPath(API_DOCS_PATH);
  const link = response.headers.get("link") ?? "";
  const html = await response.text();

  expect(link).toContain(`${API_DOCS_PATH}.md>; rel="alternate"; type="text/markdown"`);
  expect(
    (response.headers.get("vary") ?? "").split(",").map((token) => token.trim().toLowerCase()),
  ).toContain("accept");
  expect(html).toMatch(
    new RegExp(`<link[^>]+href="[^"]*${API_DOCS_PATH}\\.md"[^>]+type="text/markdown"[^>]*>`),
  );

  const headEnd = html.indexOf("</head>");
  expect(headEnd).toBeGreaterThan(-1);

  const head = html.slice(0, headEnd);
  expect(HTML_DISCOVERY_RELATIONS.length).toBeGreaterThan(0);

  for (const relation of HTML_DISCOVERY_RELATIONS) {
    // Origins differ between the preview and a deployment, so only the path of each href is pinned.
    const { pathname } = new URL(relation.href);
    const pattern = discoveryLinkPattern(relation.rel);
    const headLinks = head.match(pattern) ?? [];
    const documentLinks = html.match(pattern) ?? [];

    expect(link).toContain(`${pathname}>; rel="${relation.rel}"; type="${relation.type}"`);
    expect(headLinks).toHaveLength(1);
    expect(documentLinks).toHaveLength(1);
    expect(headLinks[0]).toMatch(
      new RegExp(`href="https?://[^"]+${escapeRegExp(pathname)}"`),
    );
    expect(headLinks[0]).toContain(`type="${relation.type}"`);
  }
});

// A failed HTML page has no Markdown twin: the advertised `.md` URL would fail the same way.
test("does not advertise a Markdown alternate on a missing docs page", async () => {
  const response = await fetchAppPath("/docs/no-such-page-exists");
  const link = response.headers.get("link") ?? "";

  expect(response.status).toBe(404);
  // Other `rel="alternate"` values share this header, so pin the Markdown one by its type.
  expect(link).not.toContain('type="text/markdown"');
  expect(link).toContain(`${LLMS_TXT_PATH}>; rel="describedby"`);
});

test.runIf(seededDocsSelected)("redirects an old docs .md path to its current .md URL", async () => {
  const response = await fetchAppPath(`${SEEDED_DOCS_REDIRECT_FROM_PATH}.md`, { redirect: "manual" });

  expect(response.status).toBe(301);
  const location = new URL(response.headers.get("location") ?? "", "http://localhost");
  expect(location.pathname).toBe(`${SEEDED_DOCS_ENTRY_PATH}.md`);
});

test.runIf(seededDocsGroupSelected)("rejects unsupported Markdown for a readable docs group", async () => {
  const html = await fetchAppPath(seededDocsGroupPath, { redirect: "manual" });
  expect(html.status).toBe(200);
  expect(html.headers.get("location")).toBeNull();
  const response = await fetchAppPath(`${seededDocsGroupPath}.md`);

  expect(response.status).toBe(406);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ error: "MARKDOWN_UNAVAILABLE" });
});

test("serves llms.txt with code documentation and search discovery", async () => {
  const response = await fetchAppPath(LLMS_TXT_PATH);

  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toMatch(/^text\/plain\b/);
  expect(response.headers.get("link")).toContain(`${LLMS_TXT_PATH}>; rel="describedby"`);

  const body = await response.text();
  expect(body.split("\n")[0]).toBe(`# ${SITE_NAME}`);
  const links = readLlmsLinks(body);
  for (const pathname of [API_DOCS_PATH, API_AUTH_DOCS_PATH, API_ERRORS_DOCS_PATH, MCP_DOCS_PATH]) {
    expect(links.filter((link) => link.pathname === `${pathname}.md`)).toHaveLength(1);
  }
  const search = links.filter((link) => link.pathname === DOCS_SEARCH_API_PATH);
  expect(search).toHaveLength(1);
  expect(search[0].searchParams.get("q")).toBe("authentication");
  expect(search[0].searchParams.get("limit")).toBe("8");
  const searchLine = body.split("\n").find((line) => line.includes(search[0].href)) ?? "";
  for (const parameter of ["q", "locale", "limit"]) {
    expect(searchLine).toContain(`\`${parameter}\``);
  }
  expect(searchLine).toContain("1-20");
});

test.runIf(seededDocsSelected)("includes selected seeded CMS docs in llms.txt", async () => {
  const body = await (await fetchAppPath(LLMS_TXT_PATH)).text();
  expect(body).toMatch(
    new RegExp(
      `^- \\[${escapeRegExp(SEEDED_DOCS_ENTRY.title)}\\]\\(https?://[^)]+${SEEDED_DOCS_ENTRY_PATH}\\.md\\): `,
      "m",
    ),
  );
  expect(body).not.toMatch(new RegExp(`^### \\[${escapeRegExp(SEEDED_DOCS_ENTRY.title)}\\]`, "m"));
});

test("redirects the old docs llms.txt URL to the root file", async () => {
  const response = await fetchAppPath("/docs/llms.txt", { redirect: "manual" });

  expect(response.status).toBe(301);
  const location = new URL(response.headers.get("location") ?? "", "http://localhost");
  expect(location.pathname).toBe(LLMS_TXT_PATH);
});

// The two surfaces an agent can act on rather than only read. Origins differ between the preview
// and a deployment, so only the paths are asserted.
test("points agents at the OpenAPI document and the MCP endpoint from llms.txt", async () => {
  const response = await fetchAppPath(LLMS_TXT_PATH);
  const body = await response.text();

  expect(response.status).toBe(200);
  const links = readLlmsLinks(body);
  for (const pathname of [API_CATALOG_PATH, API_OPENAPI_SPEC_PATH, MCP_PATH]) {
    expect(links.filter((link) => link.pathname === pathname)).toHaveLength(1);
  }
  for (const capability of ["linkset", "operations, scopes, schemas, and errors", "Streamable HTTP", "API key or OAuth"]) {
    expect(body).toContain(capability);
  }
  expect(body).not.toContain("OpenAPI 3.1 document: `GET");
  expect(body).not.toContain("MCP endpoint (Streamable HTTP): `");
  expect(body).toContain(API_AUTH_DOCS_PATH);
  expect(body).toContain(`${API_AUTH_DOCS_PATH}.md`);
  expect(body).toContain(MCP_DOCS_PATH);
});

test("lists each static Markdown page once before search and action capabilities in llms.txt", async () => {
  const response = await fetchAppPath(LLMS_TXT_PATH);
  const body = await response.text();
  expect(response.status).toBe(200);
  const pathnames = readLlmsLinks(body).map((link) => link.pathname);
  const searchIndex = pathnames.indexOf(DOCS_SEARCH_API_PATH);
  const actionsIndex = pathnames.indexOf(API_CATALOG_PATH);
  expect(searchIndex).toBeGreaterThan(-1);
  expect(actionsIndex).toBeGreaterThan(searchIndex);
  for (const pathname of ["/index.md", "/privacy.md", "/terms.md", `${API_DOCS_PATH}.md`]) {
    expect(pathnames.filter((path) => path === pathname)).toHaveLength(1);
    expect(pathnames.indexOf(pathname)).toBeLessThan(searchIndex);
  }
});

function readLlmsLinks(body: string): URL[] {
  return Array.from(body.matchAll(/^- \[[^\n]+\]\((https?:\/\/[^)\s]+)\)(?:: .*)?$/gm), (match) => new URL(match[1]));
}

// The frame heading must be the page `<h1>`, never the document `<title>`: the root layout template
// suffixes that title with the site name, so sourcing it there gave two H1 lines, one branded.
test("serves static docs and legal pages as markdown", async () => {
  const pages = [
    { mdPath: `${API_DOCS_PATH}.md`, heading: defaultMessages.Client.Docs.ApiReference.title },
    { mdPath: "/terms.md", heading: defaultMessages.Legal.Terms.title },
    { mdPath: "/privacy.md", heading: defaultMessages.Legal.Privacy.title },
    { mdPath: "/index.md", heading: defaultMessages.Landing.Hero.titleLine1 },
  ];

  for (const { mdPath, heading } of pages) {
    const response = await fetchAppPath(mdPath);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^text\/markdown\b/);

    const body = await response.text();
    const topHeadings = body.split("\n").filter((line) => line.startsWith("# "));

    expect(topHeadings).toHaveLength(1);
    expect(topHeadings[0]).toContain(heading);
    expect(topHeadings[0].endsWith(` - ${SITE_NAME}`)).toBe(false);

    const source = body.split("\n").find((line) => line.startsWith("Source: "));
    expect(source).toBeDefined();
    expect(new URL(source!.slice("Source: ".length)).pathname).toBe(
      parseMarkdownPagePath(mdPath),
    );

    // Conversion invariants only. What the schema renders for a given field is unit-tested in
    // `src/lib/api/reference-model.test.ts` and `_components/api-schema-fields.test.ts`, so no
    // assertion here may name an endpoint, a field, or a scope this template happens to ship.
    if (mdPath === `${API_DOCS_PATH}.md`) {
      expect(body).toContain(
        defaultMessages.Client.Docs.ApiReference.agentGuidance.replace("{mcpPath}", MCP_PATH),
      );
      // `PROBLEM_JSON_CONTENT_TYPE` pulls in `cloudflare:workers` through the rate limiter, which
      // this plain-Node runner cannot resolve, so the media type is restated rather than imported.
      expect(body).toContain("application/problem+json");
      expect(body).not.toContain("[](#operation-");

      for (const operation of await readSpecOperations()) {
        expect(body).toContain(apiOperationPathname(operation.operationId));
      }
      expect(body).not.toContain(`\n${defaultMessages.Client.Docs.ApiReference.errorResponsesLabel}\n`);
    }

    if (mdPath === "/index.md") {
      // The hero `<h1>` spans two lines with a `<br>`; the frame heading joins them into one.
      expect(topHeadings[0]).toContain(defaultMessages.Landing.Hero.titleLine2);

      // The conversion contract, not the marketing copy of the day: a component that declares its
      // label as content with `data-markdown` keeps it, and a plain page action never appears.
      for (const question of faqQuestions(defaultMessages)) {
        expect(body).toContain(`### ${question}`);
      }

      expect(body).toContain(defaultMessages.Landing.Faq.isFree.answer.split("<link>")[0]);
      expect(body).not.toContain(defaultMessages.Client.Landing.Cta.copy);
      expect(body).not.toContain("<!--");
    }
  }
});

test("renders the agent platform docs pages that are app routes", async () => {
  const pages = [
    { pathname: API_AUTH_DOCS_PATH, heading: defaultMessages.Client.Docs.Auth.title },
    { pathname: MCP_DOCS_PATH, heading: defaultMessages.Client.Docs.Mcp.title },
    { pathname: API_ERRORS_DOCS_PATH, heading: defaultMessages.Client.Docs.ApiErrors.title },
  ];

  for (const { pathname, heading } of pages) {
    await loadAppFrame(pathname);

    await expectAppPathname(pathname);
    await expectAppRole("heading", heading, { exact: true });
  }
});

// The fork-extension guide lives in docs/api/extending.md in the repo, not as an app
// route: a public page would get indexed on every deployed fork.
test("does not serve the fork-extension guide as a public route", async () => {
  const response = await fetchAppPath("/docs/extending");

  expect(response.status).toBe(404);
});

test("serves docs search results from the public API endpoint", async () => {
  const discovery = await fetchAppPath(LLMS_TXT_PATH);
  expect(discovery.status).toBe(200);
  const search = readLlmsLinks(await discovery.text()).find((link) => link.pathname === DOCS_SEARCH_API_PATH);
  expect(search).toBeDefined();
  search!.searchParams.set("limit", "3");
  search!.searchParams.set("locale", DEFAULT_LOCALE);
  const response = await fetchAppPath(`${search!.pathname}${search!.search}`);

  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toMatch(/^application\/json\b/);

  const body = await response.json() as {
    results: Array<{
      title: string;
      resolvedPath: string;
      snippet: string;
    }>;
  };

  expect(body.results.length).toBeGreaterThan(0);
  expect(body.results.length).toBeLessThanOrEqual(3);
  expect(body.results[0]).toMatchObject({
    title: defaultMessages.Client.Docs.Auth.title,
    snippet: expect.stringMatching(/authentication/i),
  });
  expect(body.results.every((result) => result.title && result.resolvedPath && result.snippet)).toBe(true);

  const resolvedPath = new URL(body.results[0]?.resolvedPath ?? "");
  expect(resolvedPath.protocol).toMatch(/^https?:$/);
  expect(resolvedPath.pathname).toBe(API_AUTH_DOCS_PATH);
});

test.runIf(seededDocsSelected)("searches docs from the command dialog", async () => {
  await loadAppFrame(SEEDED_DOCS_ENTRY_PATH, { waitForNetworkIdle: true });

  await clickAppRole("button", defaultMessages.Client.Docs.Navigation.searchButton);
  await fillAppPlaceholder(defaultMessages.Client.Docs.Search.placeholder, "authentication");

  await expectAppText(SEEDED_AUTH_DOCS_ENTRY.title, { exact: true });
});

// The reference is rendered on the server from the app's own OpenAPI document — no spec-viewer
// bundle — so every expectation is read back out of that document rather than hard-coded.
async function readSpecOperations(): Promise<
  { operationId: string; path: string; summary: string; hasErrorResponses: boolean }[]
> {
  const spec = await (await fetchAppPath(API_OPENAPI_SPEC_PATH)).json() as {
    paths: Record<
      string,
      Record<
        string,
        { operationId?: string; summary?: string; responses?: Record<string, unknown> }
      >
    >;
  };

  return Object.entries(spec.paths).flatMap(([path, item]) =>
    Object.values(item)
      .filter((operation) => operation.operationId)
      .map((operation) => ({
        operationId: operation.operationId!,
        path,
        summary: operation.summary ?? "",
        // The same non-2xx split `reference-model.ts` makes, so the count follows a fork's own
        // document rather than the operations this template happens to ship.
        hasErrorResponses: Object.keys(operation.responses ?? {}).some(
          (status) => !status.startsWith("2"),
        ),
      })),
  );
}

/** The five entities React escapes text children with, so summaries can be compared as authored. */
function decodeHtmlText(html: string): string {
  return html
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

test("renders every documented operation as a linked API directory entry", async () => {
  const operations = await readSpecOperations();
  expect(operations.length).toBeGreaterThan(0);

  const html = decodeHtmlText(await (await fetchAppPath(API_DOCS_PATH)).text());

  // Reported as one list so a regression names every operation that fell out of the HTML. The
  // anchor is the fragment the endpoint index and any external deep link point at.
  const missing = operations.filter(
    ({ operationId, path, summary }) =>
      !html.includes(`id="operation-${operationId}"`) ||
      !html.includes(path) ||
      !html.includes(summary) ||
      !html.includes(apiOperationPathname(operationId)),
  );

  expect(missing.map((operation) => operation.operationId)).toEqual([]);
});

test("completes directory, single-operation RSC and filtered history navigation", async () => {
  const operations = await readSpecOperations();
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await observeBrowserResponseBodies(page);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") {
        errors.push(message.text());
      }
    });
    page.on("crash", () => errors.push("Browser page crashed"));
    const apiPath = localizedPathname({ pathname: API_DOCS_PATH, locale: DEFAULT_LOCALE });
    const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
    const errorsUrl = new URL(localizedPathname({ pathname: API_ERRORS_DOCS_PATH, locale: DEFAULT_LOCALE }), baseUrl).href;
    const html = await completeBrowserResponse({ page, label: "directory HTML", receive: () => page.goto(new URL(apiPath, baseUrl).href) });
    expect(html.status()).toBe(200);
    await expect.poll(() => page.locator("li[data-api-operation]").count()).toBe(operations.length);
    await completeBrowserResponse({ page, label: "directory RSC", receive: async () => {
      // Match the new document's full prefetch; old-document bodies cannot survive page.goto.
      const response = page.waitForResponse((response) => {
        return response.status() === 200 && response.headers()["content-type"]?.includes("text/x-component") === true
          && response.headers()["x-nextjs-postponed"] !== "2" && new URL(response.url()).pathname === apiPath
          && response.request().headers().rsc === "1" && response.request().headers().referer === errorsUrl;
      });
      await completeBrowserResponse({ page, label: "errors HTML", receive: () => page.goto(errorsUrl) });
      await clickHydratedLocator(page.getByRole("link", { name: defaultMessages.Client.Docs.ApiErrors.apiReferenceLink, exact: true }));
      return response;
    } });
    await page.waitForURL((url) => url.pathname === apiPath);
    await expect.poll(() => page.locator("li[data-api-operation]").count()).toBe(operations.length);
    expect(await page.locator("article[data-api-operation]").count()).toBe(0);
    const [operation] = operations;
    const search = page.getByPlaceholder(defaultMessages.Client.Docs.ApiReference.searchPlaceholder);
    await clickHydratedLocator(search);
    await search.fill(operation.operationId);
    await expect.poll(() => page.locator("li[data-api-operation]:not([hidden])").count()).toBe(1);
    const detailPath = localizedPathname({ pathname: apiOperationPathname(operation.operationId), locale: DEFAULT_LOCALE });
    await completeBrowserResponse({ page, label: "operation RSC", receive: async () => {
      const [response] = await Promise.all([
        page.waitForResponse((response) => response.status() === 200 && response.headers()["content-type"]?.includes("text/x-component") === true && new URL(response.url()).pathname === detailPath && response.request().headers().rsc === "1"),
        clickHydratedLocator(page.locator(`li[id="operation-${operation.operationId}"] a`)),
      ]);
      return response;
    } });
    await page.waitForURL((url) => url.pathname === detailPath);
    expect(await page.locator("article[data-api-operation]").count()).toBe(1);
    expect(await page.getByRole("heading", { level: 1 }).textContent()).toBe(operation.summary);
    await page.goBack();
    await page.waitForURL((url) => url.pathname === apiPath && url.searchParams.get("q") === operation.operationId);
    await expect.poll(() => page.locator("li[data-api-operation]:not([hidden])").count()).toBe(1);
    await page.getByPlaceholder(defaultMessages.Client.Docs.ApiReference.searchPlaceholder).fill("no-endpoint-matches-this");
    await page.getByText(defaultMessages.Client.Docs.ApiReference.noResults, { exact: true }).waitFor({ state: "visible" });
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}, scaleE2ETimeout(60_000));

test("filters the server-rendered endpoints client-side and reflects the query in the URL", async () => {
  const operations = await readSpecOperations();
  const [first] = operations;

  await loadAppFrame(API_DOCS_PATH, { waitForNetworkIdle: true });
  await expectAppText(first.summary);

  await fillAppPlaceholder(
    defaultMessages.Client.Docs.ApiReference.searchPlaceholder,
    "no-endpoint-matches-this",
  );

  await expectAppText(defaultMessages.Client.Docs.ApiReference.noResults);
  // Hidden, not removed: the operations stay in the document for crawlers and for a no-JS reader.
  await expectAppTextHidden(first.summary);
  expect(new URL(getAppCurrentUrl()).searchParams.get("q")).toBe("no-endpoint-matches-this");
});


test("serves one operation as HTML and Markdown with its own discovery metadata", async () => {
  const operations = await readSpecOperations();
  const operation = operations.find((item) => item.hasErrorResponses) ?? operations[0];
  const pathname = apiOperationPathname(operation.operationId);
  const response = await fetchAppPath(pathname);
  expect(response.status).toBe(200);
  const html = decodeHtmlText(await response.text());
  expect(html).toContain(`id="operation-${operation.operationId}"`);
  expect(html.match(/<article\b/g)).toHaveLength(1);
  const canonical = discoveryLinkPattern("canonical");
  expect(html.match(canonical)?.[0]).toContain(pathname);
  expect(html).toContain(`${pathname}.md`);
  const markdown = await fetchAppPath(`${pathname}.md`);
  expect(markdown.status).toBe(200);
  expect(markdown.headers.get("content-type")).toMatch(/^text\/markdown\b/);
  const body = await markdown.text();
  expect(body.split("\n").filter((line) => line.startsWith("# "))).toEqual([`# ${operation.summary}`]);
  expect(body).toContain(operation.path);
  expect(body).toContain("curl");
  if (operation.hasErrorResponses) {
    const errorBlocks = body.split(`\n${defaultMessages.Client.Docs.ApiReference.errorResponsesLabel}\n`).slice(1);
    expect(errorBlocks).toHaveLength(1);
    expect(errorBlocks[0]).toMatch(/^\n- \d{3}\n\n\s+\S/);
  }
  const unknown = apiOperationPathname("unknown-operation-for-docs-regression");
  expect((await fetchAppPath(unknown)).status).toBe(404);
  expect((await fetchAppPath(`${unknown}.md`)).status).toBe(404);
});
