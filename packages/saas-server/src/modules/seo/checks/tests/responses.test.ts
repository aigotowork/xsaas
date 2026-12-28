/** @aiPurpose Exercise complete SEO checks against real HTTP streams on an isolated loopback server. */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { SEO_CHECK_ADMIN_LIMITS } from "../contracts";
import { checkSeoResponses, observeSeoSitemap } from "../responses";
import { createSeoHttpSession, isSeoUrlInScope } from "../http";
import { makeInput, makePage, renderHtml, renderSitemap, TEST_CONTEXT } from "./fixtures";

vi.mock("server-only", () => ({}));

const input = makeInput();
const path = new URL(input.resolutions[0].canonical!).pathname;
const hits: { path: string; agent?: string; cookie?: string; authorization?: string }[] = [];
let origin: string;
let handler: (req: IncomingMessage, res: ServerResponse) => void;
const server = createServer((req, res) => {
  hits.push({ path: req.url ?? "", agent: req.headers["user-agent"], cookie: req.headers.cookie, authorization: req.headers.authorization });
  handler(req, res);
});

function defaultHandler(req: IncomingMessage, res: ServerResponse): void {
  const xml = req.url === "/base/sitemap.xml";
  res.setHeader("content-type", xml ? "application/xml" : req.url === "/base/robots.txt" ? "text/plain" : "text/html");
  res.end(xml ? renderSitemap(input) : req.url === "/base/robots.txt" ? "User-agent: *\nAllow: /" : renderHtml(input));
}
function transport() {
  return { now: Date.now, fetchOrigin: origin, runtimeKind: "local" as const, fetch: globalThis.fetch };
}

beforeAll(async () => {
  await new Promise<void>((resolve) => { server.listen(0, "127.0.0.1", resolve); });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Fixture did not bind");
  }
  origin = `http://127.0.0.1:${address.port}`;
});
beforeEach(() => { hits.length = 0; handler = defaultHandler; });
afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) => { server.close((error) => error ? reject(error) : resolve()); });
});

describe("actual SEO response evidence", () => {
  test("reads actual XML, complete HTML for two UAs and no admin credentials", async () => {
    const report = await checkSeoResponses({ input, transport: transport(), limits: SEO_CHECK_ADMIN_LIMITS });
    expect(report.execution).toBe("completed");
    expect(report.issueCounts).toEqual({ fatal: 0, error: 0, warning: 0, unverified: 0 });
    expect(report.sitemap?.differences.state).toBe("comparable");
    expect(report.sitemap?.entries[0]?.loc).toBe(input.resolutions[0].canonical);
    expect(report.coverage).toMatchObject({ checkedTargets: 1, requestsUsed: 4 });
    expect(hits.filter((hit) => hit.path === path).map((hit) => hit.agent)).toEqual(expect.arrayContaining([expect.stringContaining("Googlebot"), expect.stringContaining("Twitterbot")]));
    expect(hits.every((hit) => !hit.cookie && !hit.authorization)).toBe(true);
  }, 20_000);

  test("compares actual sitemap bytes and suppresses whole-set missing claims on truncation", async () => {
    handler = (req, res) => {
      if (req.url === "/base/sitemap.xml") {
        res.setHeader("content-type", "application/xml");
        res.end('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://example.test/base/extra</loc></url><url><loc>https://example.test/base/extra</loc></url></urlset>');
      } else {
        defaultHandler(req, res);
      }
    };
    const full = await observeSeoSitemap({ input, transport: transport(), limits: SEO_CHECK_ADMIN_LIMITS });
    expect(full.differences.missing).toEqual([input.resolutions[0].canonical]);
    expect(full.differences.duplicates).toEqual(["https://example.test/base/extra"]);
    const limited = await observeSeoSitemap({ input, transport: transport(), limits: { ...SEO_CHECK_ADMIN_LIMITS, maxXmlEntries: 1 } });
    expect(limited.xmlValid).toBe(true);
    expect(limited.entriesTruncated).toBe(true);
    expect(limited.differences.state).toBe("partial");
    expect(limited.differences.missing).toEqual([]);
  });

  test("never interprets a truncated HTML body as missing tags", async () => {
    const report = await checkSeoResponses({ input, transport: transport(), limits: { ...SEO_CHECK_ADMIN_LIMITS, maxBodyBytes: 8 } });
    expect(report.execution).toBe("partial");
    expect(report.issues.some((issue) => issue.ruleId === "http.incomplete")).toBe(true);
    expect(report.issues.some((issue) => issue.ruleId === "html.title")).toBe(false);
    expect(report.coverage.unverifiedTargets).toBe(1);
  });

  test("detects XML syntax and actual canonical/noindex mismatches", async () => {
    handler = (req, res) => {
      if (req.url === path) {
        res.setHeader("content-type", "text/html");
        res.setHeader("x-robots-tag", "googlebot: noindex");
        res.end(renderHtml(input).replace(`rel="canonical" href="${input.resolutions[0].canonical}"`, 'rel="canonical" href="https://wrong.test/"'));
      } else if (req.url === "/base/sitemap.xml") {
        res.setHeader("content-type", "application/xml");
        res.end("<urlset>");
      } else {
        defaultHandler(req, res);
      }
    };
    const report = await checkSeoResponses({ input, transport: transport(), limits: SEO_CHECK_ADMIN_LIMITS });
    expect(report.sitemap?.xmlValid).toBe(false);
    expect(report.issues.map((issue) => issue.ruleId)).toEqual(expect.arrayContaining(["sitemap.unreadable", "canonical.mismatch", "robots.directives"]));
  });

  test("rejects cross-origin/private undeclared redirects before following them", async () => {
    handler = (req, res) => {
      if (req.url === path) {
        res.writeHead(302, { location: "https://example.test/base/admin" });
        res.end();
      } else {
        defaultHandler(req, res);
      }
    };
    const report = await checkSeoResponses({ input, transport: transport(), limits: SEO_CHECK_ADMIN_LIMITS });
    expect(report.observations.some((value) => value.failure === "redirect-out-of-scope")).toBe(true);
    expect(report.observations.find((value) => value.failure === "redirect-out-of-scope")?.redirects[0]).toMatchObject({ status: 302, location: "https://example.test/base/admin" });
    expect(hits.some((hit) => hit.path.includes("admin"))).toBe(false);
    expect(isSeoUrlInScope({ url: "https://example.test/base2/private", canonicalSiteUrl: TEST_CONTEXT.canonicalSiteUrl })).toBe(false);
    expect(isSeoUrlInScope({ url: "https://example.test/base/%2fadmin", canonicalSiteUrl: TEST_CONTEXT.canonicalSiteUrl })).toBe(false);
  });

  test("preserves declared redirect targets under the configured base path", async () => {
    const original = makePage();
    if (original.route.state !== "served") {
      throw new Error("Fixture must be served");
    }
    const redirect = makePage({ candidate: { ...original.candidate, source: { ...original.candidate.source, recordId: "old" } }, translationGroupId: "fixture:old", route: { state: "redirect", key: { ...original.route.key, pathname: "/old" }, target: original.route.key, status: 301 } });
    const redirectsInput = makeInput([original, redirect]);
    handler = (req, res) => {
      if (req.url?.endsWith("/old")) {
        res.writeHead(301, { location: path });
        res.end();
      } else {
        defaultHandler(req, res);
      }
    };
    const report = await checkSeoResponses({ input: redirectsInput, transport: transport(), limits: SEO_CHECK_ADMIN_LIMITS });
    expect(report.issues.some((issue) => issue.ruleId === "http.redirect")).toBe(false);
    expect(report.observations.find((value) => value.redirects.length > 0)?.redirects[0].location).toBe(input.resolutions[0].canonical);
  });

  test("hard-caps retries/requests and retains both attempt observations", async () => {
    handler = (__, res) => { res.writeHead(503); res.end("retry"); };
    const session = createSeoHttpSession({ canonicalSiteUrl: TEST_CONTEXT.canonicalSiteUrl, transport: transport(), limits: { ...SEO_CHECK_ADMIN_LIMITS, maxRequests: 2 }, allowedUrls: new Set([input.resolutions[0].canonical!]) });
    await session.fetch({ url: input.resolutions[0].canonical!, targetId: "fixture", profile: "standard", maxBytes: 100, accept: "text/html" });
    expect(session.requestsUsed).toBe(2);
    expect(session.observations.map((value) => value.status)).toEqual([503, 503]);
    expect(hits).toHaveLength(2);
  });

  test("settles stalled streams at a deadline and honours cancellation", async () => {
    handler = (__, res) => { res.writeHead(200, { "content-type": "text/html" }); res.write("<html>"); };
    const limited = { ...SEO_CHECK_ADMIN_LIMITS, deadlineMs: 100, requestTimeoutMs: 80 };
    const report = await checkSeoResponses({ input, transport: transport(), limits: limited });
    expect(report.execution).toBe("partial");
    expect(report.observations.some((value) => value.failure?.includes("timeout") || value.failure?.includes("deadline"))).toBe(true);
    const controller = new AbortController();
    controller.abort();
    const cancelled = await checkSeoResponses({ input, transport: transport(), limits: limited, signal: controller.signal });
    expect(cancelled.execution).toBe("cancelled");
  });

  test("retains received body evidence when the next stream read fails", async () => {
    const url = input.resolutions[0].canonical!;
    const received = "<html>received";
    let reads = 0;
    const session = createSeoHttpSession({
      canonicalSiteUrl: TEST_CONTEXT.canonicalSiteUrl,
      transport: {
        ...transport(),
        fetch: async () => new Response(new ReadableStream<Uint8Array>({
          pull(controller) {
            if (reads++ === 0) {
              controller.enqueue(new TextEncoder().encode(received));
            } else {
              controller.error(new Error("stream interrupted"));
            }
          },
        }, { highWaterMark: 0 })),
      },
      limits: { ...SEO_CHECK_ADMIN_LIMITS, maxRequests: 1 },
      allowedUrls: new Set([url]),
    });
    const result = await session.fetch({ url, targetId: "fixture", profile: "standard", maxBytes: 100, accept: "text/html" });
    expect(result.text).toBe(received);
    expect(result.observation).toMatchObject({ failure: "network-error", bodyComplete: false, bytesRead: new TextEncoder().encode(received).byteLength });
    expect(session.requestsUsed).toBe(1);
  });
});
