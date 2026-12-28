import { resolve } from "node:path";
import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { appAliases, resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";
import { contentFiles } from "@xsaas/tooling/build/content/plugin.ts";
import { openApiDocument } from "@xsaas/tooling/build/openapi-document.ts";
import { resolveHostDevelopmentRuntime } from "@xsaas/tooling/build/host-development-runtime.ts";
import { contentConfig } from "../config/content-sources.ts";

const application = resolveApplicationContext();
export default defineConfig(({ command, isPreview }) => {
  const development = resolveHostDevelopmentRuntime({ context: application, command, isPreview });
  return {
    root: application.hostRoot, publicDir: application.publicRoot, envDir: application.hostRoot,
    cacheDir: resolve(application.cacheRoot, "host/vite"),
    resolve: { alias: appAliases(application).vite, dedupe: ["react", "react-dom", "use-intl"] },
    server: { port: application.ports.host, strictPort: true },
    build: { outDir: application.hostOutputRoot, emptyOutDir: false },
    plugins: [
      contentFiles({ config: contentConfig, rootDir: application.appRoot, release: process.env.GITHUB_SHA ?? "fieldnotes-local" }),
      openApiDocument({ cmsEnabled: false }),
      vinext({ appDir: resolve(application.hostRoot, "src"), rscOutDir: resolve(application.hostOutputRoot, "server"), ssrOutDir: resolve(application.hostOutputRoot, "server/ssr"), clientOutDir: resolve(application.hostOutputRoot, "client") }),
      cloudflare({ configPath: development.configPath, persistState: { path: development.stateRoot }, remoteBindings: false,
        viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] } }),
      tailwindcss(),
      command === "serve" && !isPreview && {
        name: "fieldnotes:rsc-scan",
        configEnvironment(name, config) {
          const { optimizeDeps } = config;
          if (name === "rsc" && optimizeDeps?.entries) {
            // Vinext's App Router glob makes the pre-scan follow client-only mounts under react-server.
            optimizeDeps.entries = [optimizeDeps.entries].flat().filter((entry) => entry !== "src/app/**/*.{tsx,ts,jsx,js}");
          }
        },
      },
    ],
  };
});
