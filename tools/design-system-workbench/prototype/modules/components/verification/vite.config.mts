/** @aiPurpose Run the component fixture on an ephemeral local port without using the integration service. */
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { appAliases, resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";
import { fileURLToPath } from "node:url";

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  cacheDir: fileURLToPath(new URL("../../../../../../node_modules/.vite/design-system-components", import.meta.url)),
  plugins: [react(), tailwindcss()],
  define: { "process.env.NEXT_PUBLIC_SITE_URL": JSON.stringify("") },
  resolve: { alias: appAliases(resolveApplicationContext()).vite },
  server: { host: "127.0.0.1", port: 0, strictPort: true, fs: { allow: [fileURLToPath(new URL("../../../../../..", import.meta.url))] } },
});
