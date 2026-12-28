import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, truncate, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DEPLOYMENT_LIMITS, deploymentArtifactMetrics, deploymentArtifactViolations, inspectDeploymentArtifact } from "./deployment-artifact.mjs";
import { resolveApplicationContext } from "../application/context.mjs";
import { applicationEnvironment } from "../application/launcher.mjs";
import { metricsHistoryPath } from "../utils/metrics.mjs";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
let fixture;
let report;

beforeAll(async () => {
  fixture = await makeFixture();
  report = await inspectDeploymentArtifact({ configPath: fixture.configPath, analysisDirectory: join(fixture.directory, ".bundle-analysis") });
}, 30_000);

afterAll(async () => {
  await rm(fixture.directory, { recursive: true, force: true });
});

describe("native deployment population", () => {
  it("counts rule-matched modules including unused and non-JS files, but not maps or CDN files", () => {
    const moduleEntries = Object.entries(fixture.files).filter(([name]) => name.startsWith("server/") && /\.(?:js|mjs|txt)$/.test(name));
    const expectedBytes = moduleEntries.reduce((total, [, contents]) => total + Buffer.byteLength(contents), 0);
    expect(report.worker.moduleCount).toBe(moduleEntries.length);
    expect(report.worker.uncompressedBytes).toBe(expectedBytes);
    expect(report.largestModules.map((module) => module.name)).toContain("chunks/unused.mjs");
    expect(report.largestModules.map((module) => module.name)).toContain("message.txt");
    const expectedGzip = gzipSync(Buffer.concat([
      ...moduleEntries.filter(([name]) => name !== "server/index.js").sort(([left], [right]) => left.localeCompare(right)).map(([, content]) => Buffer.from(content)),
      Buffer.from(fixture.files["server/index.js"]),
    ])).length;
    expect(report.worker.gzipBytes).toBe(expectedGzip);
    expect(JSON.stringify(report)).not.toContain("private-binding-fixture");
  });

  it("measures normalized UTF-8 map parts rather than disk formatting or an invented base64 envelope", () => {
    const expectedMap = { ...fixture.map, file: "index.js", sources: ["src/entry.ts"] };
    const encoded = Buffer.from(JSON.stringify(expectedMap));
    expect(report.sourceMaps).toEqual({ count: 1, encodedBytes: encoded.length, gzipBytes: gzipSync(encoded).length });
    expect(report.sourceMaps.encodedBytes).not.toBe(Buffer.byteLength(fixture.files["server/custom.map"]));
    expect(report.sourceMaps.encodedBytes).not.toBe(encoded.toString("base64").length);
  });

  it("uses native assetsignore semantics including negation and default metadata exclusions", () => {
    const assetNames = ["app.js", "keep.map"];
    expect(report.assets.count).toBe(assetNames.length);
    expect(report.assets.bytes).toBe(assetNames.reduce((total, name) => total + Buffer.byteLength(fixture.files[`client/${name}`]), 0));
    expect(report.assets.largest.map((asset) => asset.name).sort()).toEqual(assetNames);
  });

  it("walks parsed static imports and re-exports through cycles without counting lazy or unused modules", () => {
    const names = ["index.js", "chunks/warm.js", "chunks/cycle.mjs", "chunks/reexport.mjs"];
    expect(report.startupClosure.moduleCount).toBe(names.length);
    expect(report.startupClosure.bytes).toBe(names.reduce((total, name) => total + Buffer.byteLength(fixture.files[`server/${name}`]), 0));
    expect(report.startupClosure.bytes).toBeLessThan(report.worker.uncompressedBytes);
  });

  it("reuses analyzer source groups only for chunks present in the native Worker upload", () => {
    expect(report.largestSourceGroups).toEqual([{ name: "@fixture/heavy", bytes: 42 }]);
    expect(deploymentArtifactMetrics(report)).toMatchObject({
      workerModuleCount: report.worker.moduleCount,
      sourceMapEncodedBytes: report.sourceMaps.encodedBytes,
      assetBytes: report.assets.bytes,
      startupClosureBytes: report.startupClosure.bytes,
    });
  });
});

describe("documented platform limits", () => {
  it("accepts exact platform limits and keeps Worker gzip and estimated map gzip informational", () => {
    const exact = {
      ...report,
      worker: { ...report.worker, uncompressedBytes: DEPLOYMENT_LIMITS.workerBytes, gzipBytes: DEPLOYMENT_LIMITS.workerBytes + 1 },
      sourceMaps: { ...report.sourceMaps, encodedBytes: DEPLOYMENT_LIMITS.sourceMapEncodedBytes, gzipBytes: DEPLOYMENT_LIMITS.sourceMapGzipBytes + 1 },
      assets: { ...report.assets, count: DEPLOYMENT_LIMITS.assetCount.free, largestBytes: DEPLOYMENT_LIMITS.assetBytes },
    };
    expect(deploymentArtifactViolations(exact)).toEqual([]);
  });

  it.each([
    ["worker", "uncompressedBytes", "workerBytes", "Worker uncompressed bytes"],
    ["sourceMaps", "encodedBytes", "sourceMapEncodedBytes", "Encoded source-map bytes"],
    ["assets", "largestBytes", "assetBytes", "Largest CDN asset bytes"],
  ])("rejects %s.%s above its own limit", (population, field, limit, label) => {
    const exceeded = { ...report, [population]: { ...report[population], [field]: DEPLOYMENT_LIMITS[limit] + 1 } };
    expect(deploymentArtifactViolations(exceeded)).toEqual([{ name: label, actual: DEPLOYMENT_LIMITS[limit] + 1, limit: DEPLOYMENT_LIMITS[limit] }]);
  });

  it("selects the documented plan's asset count without coupling CDN totals to the Worker cap", () => {
    const assets = { ...report.assets, count: DEPLOYMENT_LIMITS.assetCount.free + 1, bytes: DEPLOYMENT_LIMITS.workerBytes * 2 };
    expect(deploymentArtifactViolations({ ...report, plan: "free", assets })).toHaveLength(1);
    expect(deploymentArtifactViolations({ ...report, plan: "unknown", assets })).toEqual([]);
    expect(deploymentArtifactViolations({ ...report, plan: "paid", assets })).toEqual([]);
    expect(deploymentArtifactViolations({ ...report, plan: "paid", assets: { ...assets, count: DEPLOYMENT_LIMITS.assetCount.paid + 1 } })).toHaveLength(1);
  });
});

it("retains strict native source-map failures", async () => {
  const broken = await makeFixture();
  try {
    await rm(join(broken.directory, "server/custom.map"));
    await expect(inspectDeploymentArtifact({ configPath: broken.configPath })).rejects.toThrow(/Invalid source map path/);
  } finally {
    await rm(broken.directory, { recursive: true, force: true });
  }
}, 30_000);

it("rejects an oversized native asset before accepting a report", async () => {
  const oversized = await makeFixture();
  try {
    await truncate(join(oversized.directory, "client/app.js"), DEPLOYMENT_LIMITS.assetBytes + 1);
    await expect(inspectDeploymentArtifact({ configPath: oversized.configPath })).rejects.toThrow(/Asset too large/);
  } finally {
    await rm(oversized.directory, { recursive: true, force: true });
  }
}, 30_000);

it("fails the CLI on a configuration that could build instead of inspect and removes stale output", async () => {
  const rejected = await makeFixture();
  const output = join(rejected.directory, "stale-report.json");
  try {
    const config = JSON.parse(rejected.files["server/wrangler.json"]);
    await writeFile(rejected.configPath, JSON.stringify({ ...config, build: { command: "must-not-run" } }));
    await writeFile(output, "stale report");
    expect(() => execFileSync(process.execPath, [join(ROOT, "packages/tooling/src/operations/check-deployment-artifact.mjs"), "--config", rejected.configPath, "--output", output], {
      cwd: rejected.directory, env: applicationEnvironment({ context: rejected.application }), stdio: "pipe",
    })).toThrow(/generated no_bundle JSON configuration/);
    await expect(readFile(output)).rejects.toThrow(/ENOENT/);
  } finally {
    await rm(rejected.directory, { recursive: true, force: true });
  }
});

it("writes the CLI report, growth summary and the existing successful-deploy metrics row", async () => {
  const output = join(fixture.directory, "report.json");
  const summary = join(fixture.directory, "summary.md");
  const history = metricsHistoryPath({ context: fixture.application });
  const rootHistory = join(fixture.directory, "metrics/renamed-fork-deploy-size-history.jsonl");
  await mkdir(dirname(history), { recursive: true });
  await mkdir(dirname(rootHistory), { recursive: true });
  const unrelatedHistory = JSON.stringify({ totalUploadBytes: 1 }) + "\n";
  await writeFile(rootHistory, unrelatedHistory);
  await writeFile(history, JSON.stringify({ totalUploadBytes: report.worker.uncompressedBytes - 10 }) + "\n");
  const stdout = execFileSync(process.execPath, [join(ROOT, "packages/tooling/src/operations/check-deployment-artifact.mjs"), "--config", fixture.configPath, "--output", output], {
    cwd: fixture.directory,
    env: applicationEnvironment({ context: fixture.application, env: { ...process.env, GITHUB_STEP_SUMMARY: summary } }),
    encoding: "utf8",
  });
  expect(stdout).toContain(`| Worker (uncompressed) | ${report.worker.uncompressedBytes} | ${DEPLOYMENT_LIMITS.workerBytes} | ${DEPLOYMENT_LIMITS.workerBytes - report.worker.uncompressedBytes} | 10 |`);
  expect(await readFile(summary, "utf8")).toBe(stdout);
  expect(JSON.parse(await readFile(output, "utf8")).violations).toEqual([]);
  const deployLog = join(fixture.directory, "deploy.log");
  await writeFile(deployLog, `Total Upload: ${report.worker.uncompressedBytes} B / gzip: ${report.worker.gzipBytes} B`);
  execFileSync(process.execPath, [join(ROOT, "packages/tooling/src/operations/record-metrics.mjs"), deployLog, "missing-startup", "missing-ttfb", output], {
    cwd: fixture.directory, env: applicationEnvironment({ context: fixture.application }), stdio: "pipe",
  });
  const recorded = JSON.parse((await readFile(history, "utf8")).trim().split("\n").at(-1));
  expect(recorded).toMatchObject({ totalUploadBytes: report.worker.uncompressedBytes, ...deploymentArtifactMetrics(report) });
  expect(recorded).not.toHaveProperty("startupActiveMs");
  expect(await readFile(rootHistory, "utf8")).toBe(unrelatedHistory);
}, 30_000);

async function makeFixture() {
  const directory = await mkdtemp(join(tmpdir(), "deployment-artifact-fixture-"));
  const map = { version: 3, file: "original.js", sources: ["../../src/entry.ts"], sourcesContent: ["const café = 1;"], names: [], mappings: "AAAA" };
  const files = {
    "package.json": JSON.stringify({ name: "renamed-fork" }),
    "apps/artifact/package.json": JSON.stringify({ name: "@fixture/artifact", type: "module", xsaas: { id: "artifact", projectName: "renamed-fork" } }),
    "server/wrangler.json": JSON.stringify({
      name: "artifact-fixture", main: "index.js", compatibility_date: "2026-08-03", no_bundle: true,
      rules: [{ type: "ESModule", globs: ["**/*.js", "**/*.mjs"], fallthrough: false }],
      upload_source_maps: true, assets: { directory: "../client", binding: "ASSETS" },
      vars: { PRIVATE_FIXTURE: "private-binding-fixture" },
    }),
    "server/index.js": 'import { warm } from "./chunks/warm.js"; export { reexport } from "./chunks/reexport.mjs"; export default { fetch() { return new Response(warm); } }; export const lazy = () => import("./chunks/lazy.js");\n//# sourceMappingURL=custom.map\n',
    "server/chunks/warm.js": 'import "./cycle.mjs"; export const warm = "ready";',
    "server/chunks/cycle.mjs": 'export { warm } from "./warm.js";',
    "server/chunks/reexport.mjs": 'export const reexport = "ready";',
    "server/chunks/lazy.js": 'export const lazy = "lazy";',
    "server/chunks/unused.mjs": 'export const unused = "unused";',
    "server/message.txt": "module data",
    "server/custom.map": JSON.stringify(map, null, 2),
    "server/unreferenced.map": JSON.stringify({ version: 3, sources: [], names: [], mappings: "" }),
    "server/ignored.css": ".ignored {}",
    "client/app.js": "browser-only bytes".repeat(20),
    "client/skip.map": "ignored map",
    "client/keep.map": "included by negation",
    "client/ignored/private.txt": "ignored directory",
    "client/.assetsignore": "*.map\n!keep.map\nignored/\n",
    "client/_headers": "/*\n  X-Test: true\n",
    "client/_redirects": "/old /new 301\n",
    ".bundle-analysis/01-rsc.json": JSON.stringify({ outputDirectory: join(directory, "server"), chunks: [
      { fileName: "index.js", modules: [{ id: join(directory, "node_modules/@fixture/heavy/index.js"), renderedLength: 42 }] },
      { fileName: "not-uploaded.js", modules: [{ id: join(directory, "node_modules/browser-only/index.js"), renderedLength: 9999 }] },
    ] }),
  };
  for (const [name, content] of Object.entries(files)) {
    await mkdir(dirname(join(directory, name)), { recursive: true });
    await writeFile(join(directory, name), content);
  }
  return { directory, configPath: join(directory, "server/wrangler.json"), application: resolveApplicationContext({ app: "artifact", root: directory }), map, files };
}
