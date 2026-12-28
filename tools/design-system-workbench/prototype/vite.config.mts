import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { appAliases, resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";
import { readFoundationSource } from "./modules/foundations/source.mts";
import { inspectionPlugins } from "../../inspection/vite.ts";

const root = fileURLToPath(new URL(".", import.meta.url));
const foundation = readFoundationSource();

export default defineConfig(async ({ command, mode }) => {
  const context = resolveApplicationContext();
  return {
  root,
  cacheDir: `${context.cacheRoot}/design-system-workbench`,
  base: "./",
  publicDir: false,
  plugins: [react(), tailwindcss(), ...await inspectionPlugins({ command, mode, surface: "workbench", applicationEntry: "/main.tsx", context })],
  define: {
    __BASE_FINGERPRINT__: JSON.stringify(foundation.fingerprint),
    __FOUNDATION_SOURCE__: JSON.stringify(foundation),
    "process.env.NEXT_PUBLIC_SITE_URL": JSON.stringify(""),
  },
  resolve: { alias: appAliases(context).vite },
  server: { host: "127.0.0.1", port: 5184, strictPort: true, watch: { ignored: ["**/verification/**", "**/.check/**", "**/artifacts/**"] } },
  build: { outDir: `${context.outputRoot}/design-system-workbench/site`, emptyOutDir: true, cssCodeSplit: false, assetsInlineLimit: Infinity },
  };
});
