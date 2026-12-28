import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import config from "./main.ts";
import { storybookWatchOptions } from "./watch.ts";

await test("watch options preserve null, every native ignore form and other options", () => {
  assert.equal(storybookWatchOptions({ watch: null }), null);
  const directory = fileURLToPath(new URL("../../.hcom/integrations", import.meta.url));
  const callback = (path, stats) => path.endsWith(".ignored") && stats?.isFile();
  for (const ignored of [undefined, "existing-directory", /existing-pattern/, callback, ["directory", /pattern/, callback]]) {
    const watch = { ignored, interval: 37, usePolling: true, awaitWriteFinish: { stabilityThreshold: 65 } };
    const actual = storybookWatchOptions({ watch });
    assert.deepEqual(actual, { ...watch, ignored: [...(Array.isArray(ignored) ? ignored : ignored === undefined ? [] : [ignored]), directory] });
    assert.equal(watch.ignored, ignored);
    assert.equal(actual.awaitWriteFinish, watch.awaitWriteFinish);
    const inherited = actual.ignored.at(-2);
    if (ignored === callback || Array.isArray(ignored)) {
      assert.equal(inherited, callback);
      assert.equal(inherited("file.ignored", { isFile: () => true }), true);
    }
  }
});

await test("viteFinal applies the shared boundary while preserving disabled watching and server options", async () => {
  const disabled = await config.viteFinal({ server: { watch: null, port: 6100 } }, { configType: "DEVELOPMENT" });
  assert.equal(disabled.server.watch, null);
  assert.equal(disabled.server.port, 6100);
  const ignored = /keep-this-ignore/;
  const actual = await config.viteFinal({ server: { watch: { ignored }, port: 6200 } }, { configType: "PRODUCTION" });
  assert.deepEqual(actual.server.watch.ignored, [ignored, fileURLToPath(new URL("../../.hcom/integrations", import.meta.url))]);
  assert.equal(actual.server.port, 6200);
});

await test("native Vite watcher ignores integration tsconfigs while observing source, host and real config changes", { timeout: 15000 }, async () => {
  // Vite resolves root symlinks before creating its watcher; macOS tmpdir uses /var → /private/var.
  const root = await realpath(await mkdtemp(join(tmpdir(), "xsaas-story-watch-")));
  let server;
  try {
    const observed = ["tsconfig.json", "src/example.ts", "tools/storybook/main.ts", "tools/example.mjs", ".hcom/tsconfig.json", ".hcom/integrations-neighbor/tsconfig.json"];
    const hidden = ".hcom/integrations/existing/tsconfig.json";
    for (const file of [...observed, hidden]) {
      await mkdir(dirname(join(root, file)), { recursive: true });
      await writeFile(join(root, file), file.endsWith(".json") ? "{}" : "export const value = 0;\n");
    }
    server = await createServer({
      root, configFile: false, envFile: false, publicDir: false, logLevel: "silent",
      cacheDir: join(root, ".cache"),
      optimizeDeps: { noDiscovery: true, include: [] },
      server: { middlewareMode: true, hmr: false, ws: false, watch: storybookWatchOptions({ root }) },
    });
    const events = [];
    server.watcher.on("all", (event, path) => events.push({ event, path: relative(root, path).replaceAll("\\", "/") }));
    const directories = [...new Set(observed.map((file) => dirname(join(root, file))))];
    await waitFor({
      predicate: () => directories.every((directory) => server.watcher.getWatched()[directory]),
      diagnostic: () => ({ root, resolvedRoot: server.config.root, expected: directories, watched: server.watcher.getWatched() }),
    });
    await mkdir(join(root, ".hcom/integrations/new/nested"), { recursive: true });
    await writeFile(join(root, ".hcom/integrations/new/nested/tsconfig.json"), "{}");
    await writeFile(join(root, hidden), '{"compilerOptions":{}}');
    for (const file of observed) {
      await writeFile(join(root, file), file.endsWith(".json") ? '{"compilerOptions":{}}' : "export const value = 1;\n");
    }
    await waitFor({
      predicate: () => observed.every((path) => events.some((event) => event.path === path && event.event === "change")),
      diagnostic: () => ({ expected: observed, events }),
    });
    // Allow delayed native delivery after positive controls have arrived before checking absence.
    await setTimeout(250);
    assert.deepEqual(events.filter(({ path }) => path === ".hcom/integrations" || path.startsWith(".hcom/integrations/")), []);
    assert.ok(Object.keys(server.watcher.getWatched()).every((path) => {
      const directory = relative(root, path).replaceAll("\\", "/");
      return directory !== ".hcom/integrations" && !directory.startsWith(".hcom/integrations/");
    }));
  } finally {
    await server?.close();
    await rm(root, { recursive: true, force: true });
  }
});

async function waitFor({ predicate, diagnostic }) {
  const deadline = Date.now() + 5000;
  while (!predicate()) {
    assert.ok(Date.now() < deadline, `native watcher did not deliver expected source/config events: ${JSON.stringify(diagnostic())}`);
    await setTimeout(20);
  }
}
