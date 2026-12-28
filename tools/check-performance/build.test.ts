/** @aiPurpose Exercise build observations against real isolated Vite builds and failures. */
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createBuilder } from "vite";
import { afterEach, expect, test } from "vitest";
import { buildPerformance } from "./build.ts";
import { explainImport } from "./imports.mjs";

const directories: string[] = [];
afterEach(async () => {
  for (const directory of directories.splice(0)) {
    await rm(directory, { recursive: true, force: true });
  }
});

test("disabled observation installs no hooks and creates no output", () => {
  expect(buildPerformance()).toEqual([]);
  expect(buildPerformance({ enabled: false, directory: "/unavailable/profile-output" })).toEqual([]);
});

test("the real Vite CLI retains observations after consuming its profile flag", async () => {
  const root = await fixture();
  const output = join(root, "observations");
  const plugin = fileURLToPath(new URL("./build.ts", import.meta.url));
  await writeFile(join(root, "vite.config.mts"), [
    `import { buildPerformance } from ${JSON.stringify(plugin)};`,
    `export default { plugins: buildPerformance({ directory: ${JSON.stringify(output)} }), build: { reportCompressedSize: false, rolldownOptions: { input: "entry.js" } } };`,
  ].join("\n"));
  const viteCli = join(dirname(fileURLToPath(import.meta.resolve("vite/package.json"))), "bin/vite.js");
  const result = spawnSync(process.execPath, [viteCli, "build", "--profile=fixture-profile"], { cwd: root, encoding: "utf8", timeout: 20_000 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  expect((await readEvents(output)).some((event) => event.phase === "write-end")).toBe(true);
  expect(JSON.parse(await readFile(join(root, "fixture-profile.cpuprofile"), "utf8")).nodes.length).toBeGreaterThan(0);
}, 25_000);

test("real repeated and distinct environment builds retain import edges and separate rounds", async () => {
  const root = await fixture();
  const output = join(root, "observations");
  const builder = await createBuilder({
    root, configFile: false, logLevel: "silent",
    plugins: buildPerformance({ enabled: true, directory: output }),
    build: { reportCompressedSize: false, rolldownOptions: { input: join(root, "entry.js") } },
    environments: { first: { build: { outDir: "out-first" } }, second: { build: { outDir: "out-second" } } },
  });
  await builder.build(builder.environments.first);
  await builder.build(builder.environments.second);
  await builder.build(builder.environments.first);

  const events = await readEvents(output);
  const starts = events.filter((event) => event.phase === "graph-start");
  expect(starts.map((event) => event.environment)).toEqual(["first", "second", "first"]);
  expect(new Set(starts.map((event) => event.build)).size).toBe(3);
  expect(events.filter((event) => event.phase === "write-end")).toHaveLength(3);
  for (const event of events.filter((item) => item.phase === "graph-end")) {
    expect(event.wallMs).toBeGreaterThanOrEqual(0);
    expect(event.observerMs).toBeGreaterThanOrEqual(0);
    expect(event.process.rssBytes).toBeGreaterThan(0);
    const graph = JSON.parse(await readFile(join(output, event.graph), "utf8"));
    expect(graph.modules).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "static.js", importers: ["entry.js"] }),
      expect.objectContaining({ id: "lazy.js", dynamicImporters: ["entry.js"] }),
    ]));
    expect(explainImport({ modules: graph.modules, target: "lazy.js" })).toEqual({
      rooted: true, path: [{ id: "entry.js", importKind: "dynamic" }, { id: "lazy.js" }],
    });
  }
  for (const event of events.filter((item) => item.phase === "generate-end")) {
    const snapshot = JSON.parse(await readFile(join(output, event.snapshot), "utf8"));
    expect(snapshot.chunks.some((chunk: { bytes: number }) => chunk.bytes > 0)).toBe(true);
  }
}, 20_000);

test("import attribution terminates on cycles and does not invent a missing build entry", () => {
  const modules = [
    { id: "a", importers: ["b"], dynamicImporters: [] },
    { id: "b", importers: ["a"], dynamicImporters: [] },
  ];
  expect(explainImport({ modules, target: "a" })).toEqual({ rooted: false, path: [{ id: "a" }] });
  expect(() => explainImport({ modules, target: "missing" })).toThrow("Module not found");
});

test("a failed real build retains a partial graph and never reports successful writing", async () => {
  const root = await fixture();
  await writeFile(join(root, "entry.js"), 'import "./missing.js";\n');
  const output = join(root, "observations");
  const builder = await createBuilder({
    root, configFile: false, logLevel: "silent",
    plugins: buildPerformance({ enabled: true, directory: output }),
    build: { rolldownOptions: { input: join(root, "entry.js") }, outDir: "out" },
  });
  await expect(builder.buildApp()).rejects.toThrow();
  const events = await readEvents(output);
  expect(events).toEqual(expect.arrayContaining([expect.objectContaining({ phase: "graph-end", error: expect.any(String) })]));
  expect(events.some((event) => event.phase === "write-end")).toBe(false);
}, 20_000);

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "build-observation-"));
  directories.push(root);
  await writeFile(join(root, "entry.js"), 'import { value } from "./static.js"; export const result = value; export const load = () => import("./lazy.js");\n');
  await writeFile(join(root, "static.js"), "export const value = 42;\n");
  await writeFile(join(root, "lazy.js"), 'export const lazy = "later";\n');
  return root;
}

async function readEvents(directory: string) {
  const files = (await readdir(directory)).filter((file) => file.endsWith(".jsonl"));
  const events: BuildEvent[] = [];
  for (const file of files) {
    events.push(...(await readFile(join(directory, file), "utf8")).trim().split("\n").map((line) => JSON.parse(line)));
  }
  return events;
}

interface BuildEvent {
  phase: string;
  environment: string;
  build: string;
  wallMs: number;
  observerMs: number;
  graph: string;
  snapshot: string;
  process: { rssBytes: number };
}
