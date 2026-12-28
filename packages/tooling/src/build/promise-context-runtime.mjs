import { createRequire } from "node:module";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { promiseContextWorkerInputs } from "./promise-context-inputs.mjs";

const nativeRequire = createRequire(import.meta.resolve("wrangler"));
const { Miniflare, convertV4MiniflareOptions } = await import(nativeRequire.resolve("miniflare"));
const vinextDist = dirname(fileURLToPath(import.meta.resolve("vinext")));

/** Build the same ES module consumed as a Miniflare Worker; callers own its disposal. */
export async function createPromiseContextWorker({ natives }) {
  const input = promiseContextWorkerInputs();
  const bundle = await build({
    entryPoints: [input.entry], bundle: true, write: false, platform: "neutral", format: input.format,
    alias: { "vinext/internal": vinextDist }, external: input.external,
  });
  const previous = process.env.MINIFLARE_WORKERD_V8_FLAGS;
  let worker;
  try {
    process.env.MINIFLARE_WORKERD_V8_FLAGS = "--allow-natives-syntax --no-maglev";
    worker = new Miniflare(convertV4MiniflareOptions({
      modules: [
        { type: input.moduleType, path: input.moduleName, contents: bundle.outputFiles[0].text },
        { type: "ESModule", path: "v8-natives.js", contents: natives },
      ],
      compatibilityDate: "2026-08-03", compatibilityFlags: ["nodejs_compat"],
      serviceBindings: { UPSTREAM: () => new Response("own I/O") },
    }));
    await worker.ready;
    return worker;
  } catch (error) {
    await worker?.dispose();
    throw error;
  } finally {
    if (previous === undefined) {
      delete process.env.MINIFLARE_WORKERD_V8_FLAGS;
    } else {
      process.env.MINIFLARE_WORKERD_V8_FLAGS = previous;
    }
  }
}
