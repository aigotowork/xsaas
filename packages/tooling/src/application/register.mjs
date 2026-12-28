import { registerHooks } from "node:module";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { resolveApplicationContext, resolveSourceSpecifier } from "./context.mjs";

const MODULE_EXTENSIONS = new Set([".js", ".mjs", ".cjs", ".ts", ".mts", ".cts", ".jsx", ".tsx", ".json", ".node", ".wasm"]);
const context = resolveApplicationContext();

registerHooks({
  resolve(specifier, importContext, nextResolve) {
    const target = resolveSourceSpecifier({ specifier, context });
    if (target) {
      return nextResolve(pathToFileURL(target).href, importContext);
    }
    try {
      return nextResolve(specifier, importContext);
    } catch (error) {
      if (!["ERR_MODULE_NOT_FOUND", "ERR_UNSUPPORTED_DIR_IMPORT"].includes(error.code)
        || !importContext.parentURL?.startsWith("file:") || !specifier.startsWith(".")) {
        throw error;
      }
      const source = fileURLToPath(new URL(specifier, importContext.parentURL));
      const relative = path.relative(context.repoRoot, source);
      if (relative.startsWith("..") || path.isAbsolute(relative) || relative.split(path.sep).includes("node_modules")) {
        throw error;
      }
      const candidates = source.endsWith(".js") ? [source.slice(0, -3) + ".ts", source.slice(0, -3) + ".mts"]
        : MODULE_EXTENSIONS.has(path.extname(source)) ? [] : [source + ".ts", source + ".mts", source + ".mjs", path.join(source, "index.ts"), path.join(source, "index.mjs")];
      const candidate = candidates.find((file) => existsSync(file) && statSync(file).isFile());
      if (!candidate) {
        throw error;
      }
      return nextResolve(pathToFileURL(candidate).href, importContext);
    }
  },
});
