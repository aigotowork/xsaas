import { fileURLToPath } from "node:url";

/** Exact source and native module format shared by the workerd regression and analysis. */
export function promiseContextWorkerInputs() {
  return {
    loader: fileURLToPath(new URL("./promise-context-runtime.mjs", import.meta.url)),
    entry: fileURLToPath(new URL("./promise-context.worker.mjs", import.meta.url)),
    format: "esm",
    moduleType: "ESModule",
    moduleName: "worker.js",
    external: ["node:*", "./v8-natives.js"],
  };
}
