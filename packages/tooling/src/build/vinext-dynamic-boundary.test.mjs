import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire, SourceMap } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { build as bundle } from "esbuild";
import { build, parseSync, Visitor } from "vite";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

const PATCH = fileURLToPath(new URL("../../../../patches/vinext@1.3.0.patch", import.meta.url));
const VINEXT_DIST = dirname(fileURLToPath(import.meta.resolve("vinext")));
const NATIVE_TRANSFORM = join(VINEXT_DIST, "plugins/dynamic-preload-metadata.js");
const REACT = fileURLToPath(import.meta.resolve("react"));
const nativeRequire = createRequire(pathToFileURL(join(VINEXT_DIST, "index.js")));
const MODULE_SOURCE = 'import dynamic from "next/dynamic"; export const View = dynamic(() => import("./browser.js").then(m => m.View), { ssr: false, loading: () => "loading" });';

let directory;
let candidate;
let baseline;
let nativeHost;

beforeAll(async () => {
  directory = mkdtempSync(join(tmpdir(), "vinext-dynamic-boundary-"));
  const packageRoot = join(directory, "package");
  const patch = readFileSync(PATCH, "utf8");
  const paths = [...patch.matchAll(/^diff --git a\/(\S+) b\/\S+$/gm)].map((match) => match[1]);
  for (const path of paths) {
    const target = join(packageRoot, path);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(VINEXT_DIST, "..", path), target);
  }
  // The same fixtures work before activation and after pnpm installs the reviewed patch.
  if (spawnSync("git", ["apply", "--check", PATCH], { cwd: packageRoot }).status !== 0) {
    execFileSync("git", ["apply", "--reverse", PATCH], { cwd: packageRoot });
  }
  const original = readFileSync(join(packageRoot, "dist/plugins/dynamic-preload-metadata.js"), "utf8");
  execFileSync("git", ["apply", PATCH], { cwd: packageRoot });
  const patched = readFileSync(join(packageRoot, "dist/plugins/dynamic-preload-metadata.js"), "utf8");
  const index = readFileSync(join(packageRoot, "dist/index.js"), "utf8");
  let predicate;
  const parsed = parseSync("vinext.js", index);
  if (parsed.errors.length > 0) {
    throw new Error("The patched Vinext entry must parse");
  }
  new Visitor({ CallExpression(node) {
    if (node.callee.type === "Identifier" && node.callee.name === "createDynamicPreloadMetadataPlugin") {
      predicate = index.slice(node.arguments[1].start, node.arguments[1].end);
    }
  } }).visit(parsed.program);
  if (!predicate?.includes("isScanBuild")) {
    throw new Error("The patched native integration must preserve the RSC scan");
  }
  baseline = await loadNativeTransform({ source: original, name: "baseline" });
  candidate = await loadNativeTransform({ source: patched, name: "candidate", predicate });
  const { vitePluginRscMinimal } = await import("@vitejs/plugin-rsc/plugin");
  nativeHost = vitePluginRscMinimal().find((plugin) => plugin.name === "rsc:minimal");
});

afterAll(() => {
  if (directory) {
    rmSync(directory, { recursive: true, force: true });
  }
});

async function loadNativeTransform({ source, name, predicate }) {
  const target = join(directory, `${name}.mjs`);
  await bundle({
    stdin: {
      contents: `export * from ${JSON.stringify(NATIVE_TRANSFORM)}; ${predicate ? `const rscPluginModulePromise = import(${JSON.stringify(import.meta.resolve("@vitejs/plugin-rsc"))}); export const canPruneSsrLoader = ${predicate};` : ""}`,
      resolveDir: VINEXT_DIST,
    },
    outfile: target, bundle: true, platform: "node", format: "esm", logLevel: "silent",
    plugins: [{ name: "native-patch-fixture", setup(builder) {
      builder.onLoad({ filter: /dynamic-preload-metadata\.js$/ }, () => ({ contents: source, resolveDir: dirname(NATIVE_TRANSFORM), loader: "js" }));
      builder.onResolve({ filter: /^(vite|magic-string)$/ }, (args) => ({ path: nativeRequire.resolve(args.path), external: true }));
      builder.onResolve({ filter: /^file:/ }, (args) => ({ path: args.path, external: true }));
    } }],
  });
  return import(pathToFileURL(target).href);
}

async function transform({ source = MODULE_SOURCE, prune = true }) {
  const result = await candidate.transformNextDynamicPreloadMetadata(source, join(directory, "entry.js"), directory, async (specifier) => resolve(directory, specifier), prune);
  return result ?? { code: source };
}

describe("Vinext browser-only dynamic boundary", () => {
  test("removes only the known loader and keeps native fallback/options and source mappings", async () => {
    const result = await transform({});
    expect(result.code).not.toContain('import("./browser.js")');
    expect(result.code).toContain('dynamic(undefined, { ssr: false, loading: () => "loading" })');
    expect(result.map.mappings.length).toBeGreaterThan(0);
    const column = result.code.indexOf("loading:");
    const mapping = new SourceMap(JSON.parse(result.map.toString())).findEntry(0, column);
    expect(mapping.originalColumn).toBe(MODULE_SOURCE.indexOf("loading:"));
    const objectForm = await transform({ source: 'import load from "next/dynamic.js"; export const View = load({loader: function() { return import("./browser.js"); }, "ssr": false, loading: () => "loading"});' });
    expect(objectForm.code).toContain("loader: undefined");
    expect(objectForm.code).not.toContain('import("./browser.js")');
  });

  test.each([
    'dynamic(() => import("./browser.js"), options)',
    'dynamic(() => import("./browser.js"), {ssr: false, ...options})',
    'dynamic(() => import("./browser.js"), {...options, ssr: false})',
    'dynamic(() => import("./browser.js"), {ssr: false, [key]: true})',
    'dynamic(() => import("./browser.js"), {ssr: false, ssr: true})',
    'dynamic(() => import("./browser.js"), {ssr: false, loader: other})',
    'dynamic(() => import("./browser.js"), {ssr: disabled})',
    'dynamic(import("./browser.js"), {ssr: false})',
    'dynamic({loader: () => import("./browser.js"), ssr: false}, options)',
    'dynamic({loader() { return import("./browser.js"); }, ssr: false})',
    'dynamic({loader: () => import("./browser.js"), loader: other, ssr: false})',
  ])("keeps an ambiguous or eagerly evaluated call: %s", async (call) => {
    const result = await transform({ source: `import dynamic from "next/dynamic"; export const View = ${call};` });
    expect(result.code).toContain('import("./browser.js")');
  });

  test.each([
    'function example(dynamic) { return dynamic(() => import("./browser.js"), {ssr:false}); }',
    '{ const dynamic = other; dynamic(() => import("./browser.js"), {ssr:false}); }',
    'try {} catch(dynamic) { dynamic(() => import("./browser.js"), {ssr:false}); }',
  ])("respects shadowed next/dynamic bindings: %s", async (body) => {
    const result = await transform({ source: `import dynamic from "next/dynamic"; ${body}` });
    expect(result.code).toContain('import("./browser.js")');
  });

  test("keeps unrelated dynamic imports and adds metadata to SSR-enabled calls", async () => {
    const result = await transform({ source: 'import dynamic from "next/dynamic"; export const View = dynamic(() => import("./server.js")); export const data = () => import("./data.js");' });
    expect(result.code).toContain('import("./server.js")');
    expect(result.code).toContain('import("./data.js")');
    expect(result.code).toContain('loadableGenerated: { modules: ["server.js"] }');
  });

  test("prunes nested calls without overlapping source edits and retains other loader owners", async () => {
    const result = await transform({ source: 'import dynamic from "next/dynamic"; export const View = dynamic(() => { const Inner = dynamic(() => import("./inner.js"), {ssr:false}); return import("./browser.js"); }, {ssr:false, loading: () => dynamic(() => import("./fallback.js"))});' });
    expect(result.code).not.toContain('import("./inner.js")');
    expect(result.code).not.toContain('import("./browser.js")');
    expect(result.code).toContain('import("./fallback.js")');
    expect(result.code).toContain('loadableGenerated: { modules: ["fallback.js"] }');
  });

  test("leaves browser loader, loading/error callbacks and preload metadata identical to native output", async () => {
    const source = MODULE_SOURCE.replace('() => "loading"', '({error, retry}) => error ? retry() : "loading"');
    const resolver = async (specifier) => resolve(directory, specifier);
    const before = await baseline.transformNextDynamicPreloadMetadata(source, join(directory, "entry.js"), directory, resolver);
    const after = await candidate.transformNextDynamicPreloadMetadata(source, join(directory, "entry.js"), directory, resolver);
    expect(after.code).toBe(before.code);
    expect(after.map.toString()).toBe(before.map.toString());
  });

  test.each([
    { environment: "ssr", command: "build", scan: false, host: true, pruned: true },
    { environment: "ssr", command: "build", scan: true, host: true, pruned: false },
    { environment: "ssr", command: "serve", scan: false, host: true, pruned: false },
    { environment: "client", command: "build", scan: false, host: true, pruned: false },
    { environment: "rsc", command: "build", scan: false, host: true, pruned: false },
    { environment: "ssr", command: "build", scan: false, host: false, pruned: false },
  ])("preserves native host and scan distinctions: %j", async ({ environment, command, scan, host, pruned }) => {
    nativeHost.api.manager.isScanBuild = scan;
    const plugin = candidate.createDynamicPreloadMetadataPlugin(() => [], candidate.canPruneSsrLoader);
    plugin.configResolved({ root: directory, command, plugins: host ? [nativeHost] : [] });
    const result = await plugin.transform.handler.call({ environment: { name: environment }, resolve: async (specifier) => ({ id: resolve(directory, specifier) }) }, MODULE_SOURCE, join(directory, "entry.js"));
    expect(result.code.includes('import("./browser.js")')).toBe(!pruned);
  });
});

async function buildFixture({ native, server }) {
  const root = join(directory, "fixture");
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, "entry.js"), `import React from "react"; import "./view.css"; import dynamic from "next/dynamic";
export const BrowserView = dynamic(() => import("./browser.js").then(m => m.View), {ssr:false, loading: () => React.createElement("p", null, "loading")});
export const ServerView = dynamic(() => import("./server.js"), {loading: () => React.createElement("p", null, "pending")});`);
  writeFileSync(join(root, "browser.js"), 'import {label} from "./layout-engine.js"; export const View = () => label;');
  writeFileSync(join(root, "layout-engine.js"), 'export const label = "browser-layout-engine";');
  writeFileSync(join(root, "server.js"), 'export default function View() { return "server-content"; }');
  writeFileSync(join(root, "view.css"), ".browser-view { color: green; }");
  nativeHost.api.manager.isScanBuild = false;
  const result = await build({
    configFile: false, root, publicDir: false, cacheDir: join(directory, "cache"), logLevel: "silent",
    resolve: { alias: { "next/dynamic": fileURLToPath(import.meta.resolve("vinext/shims/dynamic")), react: REACT } },
    plugins: [nativeHost, native.createDynamicPreloadMetadataPlugin(() => [], candidate.canPruneSsrLoader)],
    build: { write: false, ssr: server ? join(root, "entry.js") : false, sourcemap: true, minify: false, rolldownOptions: { input: join(root, "entry.js"), external: [REACT], output: { entryFileNames: "entry-[hash].mjs", chunkFileNames: "chunks/[name]-[hash].mjs" } } },
  });
  return { output: result.output, root };
}

test("fixture bundles prove the original SSR edge, prune its graph and retain browser assets", async () => {
  const before = await buildFixture({ native: baseline, server: true });
  const after = await buildFixture({ native: candidate, server: true });
  const browser = await buildFixture({ native: candidate, server: false });
  const modules = (built) => built.output.filter((item) => item.type === "chunk").flatMap((chunk) => Object.keys(chunk.modules));
  expect(modules(before).some((id) => id.endsWith("/layout-engine.js"))).toBe(true);
  expect(modules(after).some((id) => id.endsWith("/browser.js") || id.endsWith("/layout-engine.js"))).toBe(false);
  expect(modules(after).some((id) => id.endsWith("/server.js"))).toBe(true);
  expect(modules(browser).some((id) => id.endsWith("/layout-engine.js"))).toBe(true);
  const entry = browser.output.find((item) => item.type === "chunk" && item.isEntry);
  expect(entry.dynamicImports.length).toBeGreaterThan(0);
  expect(entry.fileName).toMatch(/^entry-[\w-]+\.mjs$/);
  expect(browser.output.some((item) => item.type === "asset" && item.fileName.endsWith(".css") && String(item.source).includes(".browser-view"))).toBe(true);
  const serverEntry = after.output.find((item) => item.type === "chunk" && item.isEntry);
  expect(serverEntry.map.sources.some((source) => source.endsWith("/layout-engine.js"))).toBe(false);
  expect(serverEntry.code).toContain("DynamicSSRFalse");
  expect(serverEntry.code).toContain("loadableGenerated");
  for (const item of after.output) {
    const path = join(directory, "render", item.fileName);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, item.type === "chunk" ? item.code : item.source);
  }
  const views = await import(pathToFileURL(join(directory, "render", serverEntry.fileName)).href);
  const { createElement } = await import("react");
  const { renderToReadableStream } = await import("react-dom/server");
  const fallback = await renderToReadableStream(createElement(views.BrowserView));
  expect(await new Response(fallback).text()).toContain("loading");
  const rendered = await renderToReadableStream(createElement(views.ServerView));
  await rendered.allReady;
  expect(await new Response(rendered).text()).toContain("server-content");
});
