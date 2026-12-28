/** @aiPurpose Verify the public site's real routes, localized metadata and machine/browser handoffs. */
import { expect, test, vi } from "vitest";
import { chromium, type Frame, type Page, type Response } from "playwright";

import { contentConfig } from "../../config/content-sources";
import { publicSiteConfig } from "../../config/public-site";
import { API_DOCS_PATH, API_OPENAPI_SPEC_PATH } from "../../config/constants";
import { STATIC_PUBLIC_ROUTES } from "../../config/constants/public-site/public-routes";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "../../config/i18n/config";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { PUBLIC_SKILLS } from "@xsaas/saas-server/modules/public-site/skills.ts";
import { escapeHtml } from "@xsaas/saas-server/runtime/utils/escape-html.ts";
import { clickAppRole, expectAppText, fetchAppPath, getAppPage, getAppRequestUrls, loadAppFrame } from "./app-frame";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";

vi.mock("server-only", () => ({}));

const publicPages = STATIC_PUBLIC_ROUTES.filter(({ metaNamespace }) => metaNamespace.startsWith("PublicSite."));
const pageCases = publicPages.flatMap((route) => ENABLED_LOCALES.map((locale) => ({ ...route, locale })));
const swaggerDiagnosticLimit = 24;
const swaggerDiagnosticFrameLimit = 4;

test.each(pageCases)("serves $pathname with $locale content and declared metadata", async ({ pathname, locale, metaNamespace }) => {
  const path = localizedPathname({ pathname, locale });
  const response = await fetchAppPath(path, { headers: { "accept-language": locale } });
  expect(response.status).toBe(200);
  const html = await response.text();
  const t = await getTranslator({ locale, namespace: metaNamespace });
  expect(html).toContain('lang="' + locale + '"');
  expect(html).toContain(escapeHtml(t("title")));
  expect(html).toMatch(/<h1\b[^>]*>[\s\S]+?<\/h1>/);
});

test("loads Swagger only on request and opens the same public OpenAPI document", async () => {
  const messages = await loadCatalog(DEFAULT_LOCALE);
  const labels = messages.PublicSite.Swagger.frame;
  await loadAppFrame(localizedPathname({ pathname: API_DOCS_PATH, locale: DEFAULT_LOCALE }));
  await clickAppRole("link", messages.Client.Docs.ApiReference.playgroundLink, { exact: true });
  await expectAppText(labels.idle, { exact: true });
  expect(getAppRequestUrls().some((url) => new URL(url).pathname.startsWith("/swagger-ui/"))).toBe(false);

  const swaggerDiagnostics = observeSwaggerDiagnostics({ page: getAppPage(), labels });
  const openedAt = performance.now();
  try {
    await clickAppRole("button", labels.open, { exact: true });
    await getAppPage().getByRole("status").filter({ hasText: labels.ready }).waitFor({ state: "visible", timeout: scaleE2ETimeout(30_000) });
    console.info("[Swagger readiness complete]", JSON.stringify({ elapsedMs: Math.round(performance.now() - openedAt), ...await swaggerDiagnostics.read() }));
  } catch (error) {
    console.info("[Swagger readiness diagnostics]", JSON.stringify(await swaggerDiagnostics.read()));
    throw error;
  } finally {
    swaggerDiagnostics.dispose();
  }
  const requests = getAppRequestUrls();
  expect(requests.some((url) => new URL(url).pathname === API_OPENAPI_SPEC_PATH)).toBe(true);
  expect(requests.some((url) => new URL(url).pathname.endsWith("/swagger-ui-bundle.js"))).toBe(true);
  expect(requests.some((url) => url.includes("validator.swagger.io"))).toBe(false);

  await clickAppRole("button", labels.close, { exact: true });
  await expectAppText(labels.idle, { exact: true });
}, scaleE2ETimeout(45_000));

test("distributes versioned product skills and refuses unknown names and versions", async () => {
  for (const skill of PUBLIC_SKILLS) {
    const path = "/agent-skills/" + skill.name + "/SKILL.md?version=" + encodeURIComponent(skill.version);
    const response = await fetchAppPath(path);
    expect(response.status).toBe(200);
    const content = await response.text();
    expect(content).toContain("name: " + skill.name);
    expect(content).toContain('version: "' + skill.version + '"');
    expect(content).toContain("/api/v1/openapi.json");
    expect(content).toContain("/mcp");
    expect((await fetchAppPath("/agent-skills/" + skill.name + "/SKILL.md?version=unknown-version")).status).toBe(404);
  }
  expect((await fetchAppPath("/agent-skills/unpublished-skill/SKILL.md")).status).toBe(404);
});

test("serves a locale-specific public blog feed and rejects unsupported locales", async () => {
  const response = await fetchAppPath("/feed.xml?locale=" + DEFAULT_LOCALE);
  expect(response.status).toBe(contentConfig.collections.blog.enabled ? 200 : 404);
  if (contentConfig.collections.blog.enabled) {
    expect(response.headers.get("content-type")).toContain("application/rss+xml");
    const xml = await response.text();
    expect(xml).toContain('<rss version="2.0"');
    expect(xml).toContain("<language>" + DEFAULT_LOCALE + "</language>");
    expect(xml).not.toContain("/admin/");
  }
  expect((await fetchAppPath("/feed.xml?locale=not-a-supported-locale")).status).toBe(404);
});

test("redirects password managers through the existing localized reset flow", async () => {
  for (const locale of ENABLED_LOCALES) {
    const response = await fetchAppPath("/.well-known/change-password", {
      redirect: "manual",
      headers: { "accept-language": locale },
    });
    expect([302, 303, 307]).toContain(response.status);
    const location = new URL(response.headers.get("location") ?? "", response.url);
    expect(location.pathname).toBe(localizedPathname({ pathname: "/forgot-password", locale }));
    expect(response.headers.get("cache-control")).toBe("no-store");
  }
});

function observeSwaggerDiagnostics({ page, labels }: { page: Page; labels: { idle: string; loading: string; ready: string; failed: string } }) {
  const events: SwaggerDiagnosticEvent[] = [];
  const record = (event: SwaggerDiagnosticEvent) => {
    if (events.length === swaggerDiagnosticLimit) {
      events.shift();
    }
    events.push(event);
  };
  const framePath = (frame: Frame) => {
    try {
      const pathname = new URL(frame.url()).pathname;
      return pathname === "/swagger-ui/index.html" ? pathname : "[other-frame]";
    } catch {
      return "[unavailable]";
    }
  };
  const attached = (frame: Frame) => {
    if (frame !== page.mainFrame()) {
      record({ event: "frameattached", path: framePath(frame) });
    }
  };
  const navigated = (frame: Frame) => {
    if (frame !== page.mainFrame()) {
      record({ event: "framenavigated", path: framePath(frame) });
    }
  };
  const response = (value: Response) => {
    const pathname = new URL(value.url()).pathname;
    if (pathname.startsWith("/swagger-ui/") || pathname === API_OPENAPI_SPEC_PATH) {
      record({ event: "response", path: pathname.slice(0, 160), status: value.status() });
    }
  };
  page.on("frameattached", attached);
  page.on("framenavigated", navigated);
  page.on("response", response);
  return {
    async read() {
      const state = await page.evaluate(({ knownLabels, frameLimit }) => {
        const status = Array.from(document.querySelectorAll('[role="status"]')).find((element) => Object.values(knownLabels).includes(element.textContent?.trim() ?? ""));
        const statusText = status?.textContent?.trim() ?? "";
        const phase = Object.entries(knownLabels).find(([, value]) => value === statusText)?.[0] ?? "unknown";
        return {
          phase,
          statusVisible: status ? (status as HTMLElement).checkVisibility() : false,
          ariaBusy: document.querySelector('[aria-busy]')?.getAttribute("aria-busy") ?? null,
          iframeCount: document.querySelectorAll("iframe").length,
          iframes: Array.from(document.querySelectorAll<HTMLIFrameElement>("iframe")).slice(0, frameLimit).map((iframe) => {
            const isSwagger = new URL(iframe.src, document.baseURI).pathname === "/swagger-ui/index.html";
            const frameDocument = isSwagger ? iframe.contentDocument : null;
            const bundle = iframe.contentWindow && Object.getOwnPropertyDescriptor(iframe.contentWindow, "SwaggerUIBundle");
            return {
              isSwagger, titlePresent: Boolean(iframe.title), documentAvailable: Boolean(frameDocument),
              documentState: frameDocument?.readyState ?? "unavailable",
              bundleAvailable: isSwagger && typeof bundle?.value === "function",
              initializerPresent: Boolean(frameDocument?.querySelector('script[src="./initialize.js"]')),
              stylesheetReady: Boolean(frameDocument?.querySelector<HTMLLinkElement>("#swagger-ui-styles")?.sheet),
              rendererPresent: Boolean(frameDocument?.querySelector("#swagger-ui .swagger-ui")),
              specErrorPresent: Boolean(frameDocument?.querySelector("#swagger-ui .errors-wrapper")),
            };
          }),
        };
      }, { knownLabels: { idle: labels.idle, loading: labels.loading, ready: labels.ready, failed: labels.failed }, frameLimit: swaggerDiagnosticFrameLimit }).catch(() => ({ available: false }));
      return { events, state };
    },
    dispose() {
      page.off("frameattached", attached);
      page.off("framenavigated", navigated);
      page.off("response", response);
    },
  };
}

interface SwaggerDiagnosticEvent {
  event: "frameattached" | "framenavigated" | "response";
  path?: string;
  status?: number;
}

test("publishes the security contact with a fixed expiry and no response caching", async () => {
  const response = await fetchAppPath("/.well-known/security.txt");
  const isExpired = Date.parse(publicSiteConfig.securityTxtExpires) <= Date.now();
  expect(response.status).toBe(isExpired ? 503 : 200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  if (!isExpired) {
    const document = await response.text();
    expect(document).toMatch(/^Contact: (mailto:|https?:\/\/)/);
    expect(document).toContain("Expires: " + publicSiteConfig.securityTxtExpires);
    expect(document).toContain("/.well-known/security.txt");
  }
});

test("keeps missing localized pages at HTTP 404 with safe recovery content", async () => {
  // Expected document 404s are browser network errors, so use a separate SSR-only context.
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL: getE2ERuntimeEnv().E2E_BASE_URL });
    const page = await context.newPage();
    for (const locale of ENABLED_LOCALES) {
      const path = localizedPathname({ pathname: "/missing-public-site-validation-path", locale });
      const response = await page.goto(path);
      expect(response?.status()).toBe(404);
      const messages = await loadCatalog(locale);
      const labels = messages.Client.PublicSite.Discovery;
      expect(await page.getByRole("heading", { name: labels.notFoundTitle, exact: true }).isVisible()).toBe(true);
      expect(await page.getByRole("link", { name: labels.home, exact: true }).getAttribute("href")).toBe(localizedPathname({ pathname: "/", locale }));
      expect(await page.getByRole("link", { name: labels.feedback, exact: true }).getAttribute("href")).toBe(localizedPathname({ pathname: "/feedback", locale }));
    }
  } finally {
    await browser.close();
  }
});

