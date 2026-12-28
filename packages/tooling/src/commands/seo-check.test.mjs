import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { mkdtemp, open, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { SEO_CHECK_CLI_LIMITS, SEO_CHECK_INPUT_MAX_BYTES } from "@xsaas/saas-server/modules/seo/checks/contracts.ts";
import { createSeoCheckInput } from "@xsaas/saas-server/modules/seo/checks/input.ts";

const SCRIPT = fileURLToPath(new URL("./seo-check.ts", import.meta.url));
const CANONICAL_SITE = "https://cli.example.test";
const PROCESS_TIMEOUT = 60_000;
const TIMEOUT = PROCESS_TIMEOUT * 5;
let directory;
let inputPath;

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "seo-check-cli-"));
  inputPath = join(directory, "input.json");
  await writeFile(inputPath, JSON.stringify(makeInput()));
});

afterAll(async () => {
  await rm(directory, { recursive: true, force: true });
});

describe("SEO check CLI subprocesses", () => {
  test("help ignores invalid environment and missing input; no command returns usage", async () => {
    const env = { SEO_CHECK_INPUT: "/missing/manifest.json", SEO_CHECK_FORMAT: "invalid" };
    const help = await runCli({ args: ["http", "--input", "/missing/input", "--help"], env });
    expect(help.code).toBe(0);
    expect(help.stdout).toContain("Usage:");
    expect(help.stderr).toBe("");
    const noCommand = await runCli({ args: [], env });
    expect(noCommand.code).toBe(2);
    expect(noCommand.stdout).toContain("Usage:");
  }, TIMEOUT);

  test.each([
    ["rules", "--unknown"],
    ["rules", "--format", "json", "--format", "text"],
    ["rules", "--limit", "0"],
    ["rules", "--limit", String(SEO_CHECK_CLI_LIMITS.maxPages + 1)],
    ["rules", "--limit", "1.5"],
    ["rules", "--origin", "http://127.0.0.1:8787"],
    ["rules", "--format", "yaml"],
    ["rules", "--fail-on", "fatal"],
    ["rules", "extra"],
  ])("rejects invalid arguments %j without emitting a report", async (...args) => {
    const result = await runCli({ args: [...args, "--input", inputPath] });
    expect(result.code).toBe(2);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("seo-check:");
  }, TIMEOUT);

  test("rejects oversized, malformed, and unsupported manifests", async () => {
    const oversized = join(directory, "oversized.json");
    const file = await open(oversized, "w");
    try {
      await file.truncate(SEO_CHECK_INPUT_MAX_BYTES + 1);
    } finally {
      await file.close();
    }
    for (const [name, contents] of [["malformed.json", "{"], ["version.json", JSON.stringify({ ...makeInput(), schemaVersion: "future/9" })]]) {
      const path = join(directory, name);
      await writeFile(path, contents);
      const result = await runCli({ args: ["rules", "--input", path, "--format", "json"] });
      expect(result.code).toBe(2);
      expect(result.stdout).toBe("");
    }
    const result = await runCli({ args: ["rules", "--input", oversized] });
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("10 MiB");
  }, TIMEOUT);

  test("writes one complete JSON report and honors CLI over ENV", async () => {
    const result = await runCli({
      args: ["rules", "--input", "input.json", "--format", "json", "--limit", "2"],
      env: { SEO_CHECK_INPUT: "/missing/input", SEO_CHECK_FORMAT: "text", SEO_CHECK_LIMIT: "invalid" },
      cwd: directory,
    });
    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report.schemaVersion).toBe("seo-check-report/1");
    expect(report.execution).toBe("completed");
    expect(report.coverage.checkedTargets).toBe(1);
    expect(report.retention).toBe("caller-owned");
  }, TIMEOUT);

  test("ENV supplies input/format and warning threshold; confirmed errors fail", async () => {
    const warningPath = join(directory, "warning.json");
    await writeFile(warningPath, JSON.stringify(makeInput({ issue: { code: "metadata.description_missing", severity: "warning" } })));
    const env = { SEO_CHECK_INPUT: warningPath, SEO_CHECK_FORMAT: "json", SEO_CHECK_FAIL_ON: "warning" };
    const blocked = await runCli({ args: ["rules"], env });
    expect(blocked.code).toBe(1);
    expect(JSON.parse(blocked.stdout).issueCounts.warning).toBeGreaterThan(0);
    const allowed = await runCli({ args: ["rules", "--fail-on", "error"], env });
    expect(allowed.code).toBe(0);
    const errorPath = join(directory, "error.json");
    await writeFile(errorPath, JSON.stringify(makeInput({ issue: { code: "metadata.title_missing", severity: "error" }, incomplete: true })));
    const error = await runCli({ args: ["rules", "--input", errorPath, "--format", "json"] });
    expect(error.code).toBe(1);
    expect(JSON.parse(error.stdout).execution).toBe("partial");
  }, TIMEOUT);

  test("partial/truncated coverage exits 3 and cursor stays bound to its input", async () => {
    const paginatedPath = join(directory, "paginated.json");
    const input = makeInput({ count: 2 });
    await writeFile(paginatedPath, JSON.stringify(input));
    const first = await runCli({ args: ["rules", "--input", paginatedPath, "--limit", "1", "--format", "json"] });
    expect(first.code).toBe(3);
    const report = JSON.parse(first.stdout);
    expect(report.coverage.truncated).toBe(true);
    expect(report.coverage.nextCursor).toBeTypeOf("string");
    const next = await runCli({ args: ["rules", "--input", paginatedPath, "--cursor", report.coverage.nextCursor, "--format", "json"] });
    expect(next.code).toBe(0);
    expect(JSON.parse(next.stdout).coverage.checkedTargets).toBe(1);
    const wrong = await runCli({ args: ["rules", "--input", inputPath, "--cursor", report.coverage.nextCursor] });
    expect(wrong.code).toBe(2);
    const partialPath = join(directory, "partial.json");
    await writeFile(partialPath, JSON.stringify(makeInput({ incomplete: true })));
    const partial = await runCli({ args: ["rules", "--input", partialPath, "--format", "json"] });
    expect(partial.code).toBe(3);
    expect(JSON.parse(partial.stdout).execution).toBe("partial");
  }, TIMEOUT);

  test("publishes a complete file, refuses replacement and removes its temporary files", async () => {
    const output = join(directory, "report.json");
    const args = ["rules", "--input", inputPath, "--format", "json", "--output", output];
    const first = await runCli({ args });
    expect(first.code).toBe(0);
    expect(first.stdout).toBe("");
    const contents = await readFile(output, "utf8");
    expect(JSON.parse(contents).schemaVersion).toBe("seo-check-report/1");
    const second = await runCli({ args });
    expect(second.code).toBe(3);
    expect(second.stdout).toBe("");
    expect(await readFile(output, "utf8")).toBe(contents);
    expect((await readdir(directory)).filter((name) => name.startsWith(".seo-check-"))).toEqual([]);
  }, TIMEOUT);

  test("a closed stdout pipe exits 3 without an uncaught error", async () => {
    const result = await runCli({ args: ["--help"], onSpawn: (child) => child.stdout.destroy() });
    expect(result.code).toBe(3);
    expect(result.stderr).toContain("seo-check:");
    expect(result.stderr).not.toContain("Unhandled");
  }, TIMEOUT);

  test("rejects an arbitrary nonlocal manifest origin before fetching", async () => {
    const path = join(directory, "foreign.json");
    const input = makeInput();
    input.basis.canonicalSiteUrl = "https://foreign.example.test";
    await writeFile(path, JSON.stringify(input));
    const result = await runCli({ args: ["http", "--input", path, "--format", "json"] });
    expect(result.code).toBe(2);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("configured canonical site");
  }, TIMEOUT);

  test("observes actual HTTP bytes and keeps canonical URLs on the configured site", async () => {
    await withFixture({ run: async ({ origin, requests }) => {
      const result = await runCli({ args: ["http", "--input", inputPath, "--origin", origin, "--format", "json"] });
      expect(result.code).toBe(0);
      expect(result.stderr).toBe("");
      const report = JSON.parse(result.stdout);
      expect(report.observations.some((observation) => observation.status === 200 && observation.bytesRead > 0)).toBe(true);
      expect(report.basis.canonicalSiteUrl).toBe(CANONICAL_SITE);
      expect(requests).toContain("/sample-0");
    } });
  }, TIMEOUT);

  test("a redirect outside the preview scope is never requested", async () => {
    await withFixture({ run: async ({ origin, requests }) => {
      const result = await runCli({ args: ["http", "--input", inputPath, "--origin", origin, "--format", "json"] });
      expect(result.code).not.toBe(0);
      const report = JSON.parse(result.stdout);
      expect(report.observations.some((observation) => observation.failure)).toBe(true);
      expect(requests).not.toContain("/escaped");
    }, redirect: true });
  }, TIMEOUT);

  test("SIGINT aborts an active HTTP request and saves a complete cancelled report", async () => {
    await withFixture({ run: async ({ origin, requestStarted }) => {
      let child;
      const resultPromise = runCli({ args: ["http", "--input", inputPath, "--origin", origin, "--format", "json"], onSpawn: (spawned) => {
        child = spawned;
      } });
      await Promise.race([requestStarted, resultPromise.then((result) => {
        throw new Error(`CLI exited before requesting HTTP: ${result.stderr}`);
      })]);
      child.kill("SIGINT");
      const result = await resultPromise;
      expect(result.code).toBe(130);
      expect(JSON.parse(result.stdout).execution).toBe("cancelled");
    }, hang: true });
  }, TIMEOUT);
});

function runCli({ args, env = {}, cwd, onSpawn }) {
  const environment = { ...process.env, NEXT_PUBLIC_SITE_URL: CANONICAL_SITE };
  for (const key of Object.keys(environment)) {
    if (key.startsWith("SEO_CHECK_")) {
      delete environment[key];
    }
  }
  Object.assign(environment, env);
  return new Promise((resolveRun, reject) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], { cwd, env: environment, stdio: ["ignore", "pipe", "pipe"], timeout: PROCESS_TIMEOUT });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.setEncoding("utf8").on("data", (chunk) => {
      stderr += chunk;
    });
    child.once("error", reject);
    child.once("close", (code, signal) => {
      resolveRun({ code, signal, stdout, stderr });
    });
    onSpawn?.(child);
  });
}

function makeInput({ count = 1, issue, incomplete = false } = {}) {
  const capturedAt = new Date().toISOString();
  const pages = Array.from({ length: count }, (_, index) => ({
    candidate: { source: { kind: "code", sourceId: "cli-fixture", recordId: String(index) }, contentLocale: "en" },
    translationGroupId: `cli-${index}`, collection: "pages", kind: "static",
    publication: { state: "published" }, access: "public",
    route: { state: "served", key: { pathname: `/sample-${index}`, locale: "en" }, contentLocale: "en", rendition: "real" },
    title: "Fixture page", description: "Fixture description", contentPresence: "present", seo: {},
  }));
  const resolutions = pages.map((page) => ({
    candidate: page.candidate, key: page.route.key, contentLocale: "en", title: page.title, documentTitle: page.title,
    description: page.description, canonical: `${CANONICAL_SITE}${page.route.key.pathname}`,
    languages: {}, indexable: true, includeInSitemap: true, indexReasons: [], sitemapReasons: [], robots: { index: true, follow: true },
    social: { title: page.title, description: page.description, url: `${CANONICAL_SITE}${page.route.key.pathname}` },
    openGraph: { type: "website", siteName: "Fixture", locale: "en_US", localeAlternates: [] }, issues: issue ? [issue] : [],
  }));
  return createSeoCheckInput({
    snapshot: {
      collectedAt: capturedAt, configurationRevision: "cli-config", contentRelease: "cli-release", audience: "admin",
      completeness: incomplete ? "incomplete" : "complete", pages,
      sources: [{ sourceId: "cli-fixture", state: "complete", revision: "cli-source-1" }], conflicts: [], diagnostics: [],
    },
    resolutions, context: { canonicalSiteUrl: CANONICAL_SITE, environment: "production" },
  });
}

async function withFixture({ run, redirect = false, hang = false }) {
  const requests = [];
  let notifyRequest;
  const requestStarted = new Promise((resolveRequest) => {
    notifyRequest = resolveRequest;
  });
  const server = createServer((request, response) => {
    requests.push(request.url);
    notifyRequest();
    if (hang) {
      return;
    }
    if (request.url === "/robots.txt") {
      response.writeHead(200, { "Content-Type": "text/plain" });
      response.end(`User-agent: *\nAllow: /\nSitemap: ${CANONICAL_SITE}/sitemap.xml\n`);
    } else if (request.url === "/sitemap.xml") {
      response.writeHead(200, { "Content-Type": "application/xml" });
      response.end(`<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${CANONICAL_SITE}/sample-0</loc></url></urlset>`);
    } else if (request.url === "/sample-0" && redirect) {
      response.writeHead(302, { Location: "http://127.0.0.1:1/escaped" });
      response.end();
    } else if (request.url === "/sample-0") {
      response.writeHead(200, { "Content-Type": "text/html" });
      response.end(`<!doctype html><html lang="en"><head><title>Fixture page</title><meta name="description" content="Fixture description"><meta name="robots" content="index,follow"><link rel="canonical" href="${CANONICAL_SITE}/sample-0"><meta property="og:title" content="Fixture page"><meta property="og:description" content="Fixture description"><meta property="og:url" content="${CANONICAL_SITE}/sample-0"><meta property="og:type" content="website"><meta property="og:site_name" content="Fixture"><meta property="og:locale" content="en_US"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="Fixture page"><meta name="twitter:description" content="Fixture description"></head><body><h1>Fixture page</h1><p>Fixture content</p></body></html>`);
    } else {
      response.writeHead(404);
      response.end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    await run({ origin: `http://127.0.0.1:${server.address().port}`, requests, requestStarted });
  } finally {
    server.closeAllConnections();
    await new Promise((resolveClose, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
        } else {
          resolveClose();
        }
      });
    });
  }
}
