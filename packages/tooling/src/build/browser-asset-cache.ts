/** @aiPurpose Emit a versioned static-resource Service Worker only in production client builds. */
import { fileURLToPath } from "node:url";

import { build } from "esbuild";
import type { Plugin } from "vite";

/** @aiPurpose Compile the independent browser worker. @aiUsage Pass the application's build release; no runtime server imports are added. */
export function browserAssetCache({ release }: { release: string }): Plugin {
  return {
    name: "browser-asset-cache",
    apply: "build",
    async generateBundle() {
      if (this.environment.name !== "client") {
        return;
      }

      const result = await build({
        entryPoints: [fileURLToPath(new URL(import.meta.resolve("@xsaas/saas-client/runtime/assets/worker.js")))],
        bundle: true,
        write: false,
        minify: true,
        platform: "browser",
        target: "es2022",
        define: { __BROWSER_ASSET_BUILD_ID__: JSON.stringify(release) },
      });

      this.emitFile({ type: "asset", fileName: "asset-worker.js", source: result.outputFiles[0].text });
    },
  };
}
