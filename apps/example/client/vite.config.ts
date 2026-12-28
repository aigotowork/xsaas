import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { appAliases, resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";
import { publicEnvironment } from "@xsaas/tooling/build/public-environment.ts";

const application = resolveApplicationContext();
export default defineConfig({
  root: application.clientRoot, publicDir: application.publicRoot, cacheDir: `${application.cacheRoot}/client/vite`,
  resolve: { alias: appAliases(application).vite, dedupe: ["react", "react-dom", "use-intl"] },
  plugins: [publicEnvironment({ context: application }), react(), tailwindcss()],
  server: { port: application.ports.client, strictPort: true, proxy: { "/api": { target: `http://127.0.0.1:${application.ports.host}`, changeOrigin: false }, "/docs": { target: `http://127.0.0.1:${application.ports.host}`, changeOrigin: false } } },
  build: { outDir: application.clientOutputRoot, emptyOutDir: true },
});

