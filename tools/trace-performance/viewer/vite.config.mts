/** @aiPurpose Isolated local host for the scenario report viewer, without application runtime plugins. */
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  base: "./",
  publicDir: false,
  plugins: [react()],
  cacheDir: fileURLToPath(new URL("../../../node_modules/.vite/scenario-viewer", import.meta.url)),
  server: { host: "127.0.0.1", port: 5186, strictPort: true },
  build: {
    outDir: fileURLToPath(new URL("../../../tmp/scenario-viewer/site", import.meta.url)),
    emptyOutDir: true,
    cssCodeSplit: false,
    assetsInlineLimit: Infinity,
  },
});
