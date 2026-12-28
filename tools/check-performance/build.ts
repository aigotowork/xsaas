/** @aiPurpose Observe build phases and import graphs without wrapping module transforms. */
import { randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { availableParallelism, freemem, loadavg, totalmem } from "node:os";
import { isAbsolute, join, relative, resolve } from "node:path";
import type { Plugin } from "vite";

const DEFAULT_DIRECTORY = "tmp/check-performance/build";

/** @aiPurpose Capture per-build boundaries and dependency attribution on demand.
 * @aiUsage Enable with the existing Vite --profile flag; output stays outside deployable artifacts.
 */
export function buildPerformance({
  // Vite removes --profile before loading config; its native session preserves that intent.
  enabled = process.argv.some((arg) => arg === "--profile" || arg.startsWith("--profile=")) || "__vite_profile_session" in globalThis,
  directory = DEFAULT_DIRECTORY,
}: {
  enabled?: boolean;
  directory?: string;
} = {}): Plugin[] {
  if (!enabled) {
    return [];
  }
  const instance = randomUUID();
  const origin = performance.now();
  const states = new WeakMap<object, BuildState>();
  let root = process.cwd();
  let output = resolve(root, directory);
  let sequence = 0;

  function record({ phase, environment, build, ...details }: {
    phase: string;
    environment?: string;
    build?: string;
    [key: string]: unknown;
  }) {
    const event = {
      phase, environment, build, ...details,
      instance, pid: process.pid, atMs: performance.now() - origin,
      timestamp: new Date().toISOString(),
      process: { cpuMicros: process.cpuUsage(), rssBytes: process.memoryUsage.rss(), maxRssKiB: process.resourceUsage().maxRSS },
      host: { cpus: availableParallelism(), load: loadavg(), freeBytes: freemem(), totalBytes: totalmem() },
    };
    appendFileSync(join(output, `events-${process.pid}.jsonl`), `${JSON.stringify(event)}\n`);
    process.stderr.write(`[build-profile] ${phase} ${environment ?? "config"} ${build ?? ""}\n`);
  }

  function identify(id: string) {
    return isAbsolute(id) ? relative(root, id).replaceAll("\\", "/") : id;
  }

  function queueSnapshot({ state, environment, fileName, value }: {
    state: BuildState;
    environment: string;
    fileName: string;
    value: unknown;
  }) {
    const content = JSON.stringify(value);
    const started = performance.now();
    const write = writeFile(join(output, fileName), content).then(() => {
      record({ phase: "snapshot-written", environment, build: state.id, snapshot: fileName, writeMs: performance.now() - started });
    }).catch((error: unknown) => {
      state.failed = true;
      state.snapshotError = error;
    });
    state.writes.push(write);
  }

  return [{
    name: "xsaas:build-performance",
    apply: "build",
    sharedDuringBuild: true,
    configResolved(config) {
      root = config.root;
      output = resolve(root, directory);
      mkdirSync(output, { recursive: true });
      record({ phase: "config-resolved", root, node: process.version, mode: config.mode });
    },
    buildStart() {
      const state: BuildState = { id: `${instance}-${++sequence}`, started: performance.now(), failed: false, writes: [] };
      states.set(this.environment, state);
      record({ phase: "graph-start", environment: this.environment.name, build: state.id });
    },
    buildEnd(error) {
      const state = states.get(this.environment);
      if (!state) {
        return;
      }
      const wallMs = performance.now() - state.started;
      const observerStarted = performance.now();
      state.failed = Boolean(error);
      const modules = [...this.getModuleIds()].flatMap((id) => {
        const info = this.getModuleInfo(id);
        return info ? [{
          id: identify(id), isEntry: info.isEntry,
          importers: info.importers.map(identify), dynamicImporters: info.dynamicImporters.map(identify),
          imports: info.importedIds.map(identify), dynamicImports: info.dynamicallyImportedIds.map(identify),
        }] : [];
      });
      const graph = `${state.id}-modules.json`;
      queueSnapshot({ state, environment: this.environment.name, fileName: graph, value: { environment: this.environment.name, build: state.id, modules } });
      record({
        phase: "graph-end", environment: this.environment.name, build: state.id,
        wallMs, modules: modules.length, graph, error: error?.message,
        observerMs: performance.now() - observerStarted,
      });
    },
    renderStart() {
      const state = states.get(this.environment);
      if (state) {
        state.renderStarted = performance.now();
        record({ phase: "render-start", environment: this.environment.name, build: state.id });
      }
    },
    generateBundle(_options, bundle) {
      const state = states.get(this.environment);
      if (!state) {
        return;
      }
      const wallMs = performance.now() - (state.renderStarted ?? state.started);
      const observerStarted = performance.now();
      const chunks = Object.values(bundle).flatMap((item) => item.type === "chunk" ? [{
        fileName: item.fileName, bytes: Buffer.byteLength(item.code), isEntry: item.isEntry,
        imports: item.imports, dynamicImports: item.dynamicImports,
        modules: Object.entries(item.modules).map(([id, info]) => ({ id: identify(id), renderedBytes: info.renderedLength })),
      }] : []);
      const snapshot = `${state.id}-chunks.json`;
      queueSnapshot({ state, environment: this.environment.name, fileName: snapshot, value: { environment: this.environment.name, build: state.id, chunks } });
      record({
        phase: "generate-end", environment: this.environment.name, build: state.id,
        wallMs, chunks: chunks.length, snapshot, observerMs: performance.now() - observerStarted,
      });
    },
    writeBundle() {
      const state = states.get(this.environment);
      if (state) {
        record({ phase: "write-end", environment: this.environment.name, build: state.id, wallMs: performance.now() - state.started });
      }
    },
    renderError() {
      const state = states.get(this.environment);
      if (state) {
        state.failed = true;
        record({ phase: "render-error", environment: this.environment.name, build: state.id });
      }
    },
    async closeBundle() {
      const state = states.get(this.environment);
      if (state) {
        await Promise.all(state.writes);
        record({ phase: "build-close", environment: this.environment.name, build: state.id, failed: state.failed, error: state.snapshotError ? String(state.snapshotError) : undefined });
        states.delete(this.environment);
        if (state.snapshotError) {
          throw state.snapshotError;
        }
      }
    },
  }];
}

interface BuildState {
  id: string;
  started: number;
  renderStarted?: number;
  failed: boolean;
  writes: Promise<void>[];
  snapshotError?: unknown;
}
