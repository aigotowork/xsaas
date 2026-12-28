import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { appAliases, resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";
import { publicEnvironment } from "@xsaas/tooling/build/public-environment.ts";

import { ENABLED_LOCALES } from "../config/i18n/config";
import { inspectionPlugins } from "../../../tools/inspection/vite";

const context = resolveApplicationContext({ app: "starter", root: fileURLToPath(new URL("../../..", import.meta.url)) });
const localePrefix = `(?:(?:${ENABLED_LOCALES.join("|")})/)?`;
const nativeDocuments = new RegExp(`^/(?:${ENABLED_LOCALES.join("|")})?/?$|^/${localePrefix}(?:sign-in|sign-up|settings|dashboard|notifications|oauth|reset-password|forgot-password|verify-email)(?:/|$)`);
const signInPath = new RegExp(`^/${localePrefix}sign-in/?$`);
const apiTarget = `http://127.0.0.1:${context.ports.host}`;

export default defineConfig(async ({ command, mode }) => ({
  root: context.adminRoot,
  publicDir: context.publicRoot,
  cacheDir: `${context.cacheRoot}/admin-vite`,
  plugins: [publicEnvironment({ context }), ...await inspectionPlugins({ command, mode, surface: "admin", applicationEntry: "/dev/main.tsx", context }), react(), tailwindcss(), {
    name: "xsaas:admin-native-documents",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? "/", `http://${request.headers.host}`);
        if (request.method !== "GET" || !request.headers.accept?.includes("text/html") || !nativeDocuments.test(url.pathname)) {
          next();
          return;
        }
        if (signInPath.test(url.pathname) && url.searchParams.has("redirect")) {
          url.searchParams.set("standalone", "admin");
        }
        // Host documents need the host's Vite asset graph; retain the cookie hostname.
        url.port = String(context.ports.host);
        response.writeHead(307, { Location: url.href });
        response.end();
      });
    },
  } satisfies Plugin],
  resolve: { alias: appAliases(context).vite, dedupe: ["react", "react-dom"] },
  server: {
    port: context.ports.admin,
    strictPort: true,
    proxy: {
      "/api": { target: apiTarget, changeOrigin: false },
      "/auth": { target: apiTarget, changeOrigin: false },
      "^/(?:[^/]+/)?admin/database/query$": { target: apiTarget, changeOrigin: false },
      "^/(?:[^/]+/)?admin/mail/[^/]+/content/": { target: apiTarget, changeOrigin: false },
    },
  },
  build: { outDir: context.adminOutputRoot, emptyOutDir: true },
}));
