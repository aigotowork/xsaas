import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { appAliases, resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";
import { publicEnvironment } from "@xsaas/tooling/build/public-environment.ts";
import { inspectionPlugins } from "../../../tools/inspection/vite";
import { ENABLED_LOCALES } from "../config/i18n/config";

const context = resolveApplicationContext({ app: "starter", root: fileURLToPath(new URL("../../..", import.meta.url)) });
const target = `http://127.0.0.1:${context.ports.host}`;
const localePrefix = `(?:(?:${ENABLED_LOCALES.join("|")})/)?`;
const nativeSitePattern = `^/(?:${ENABLED_LOCALES.join("|")})?/?$|^/${localePrefix}(?:(?:admin|oauth|r|docs|blog|pricing|about|contact|security|status|changelog|skills|integrations|privacy|terms|feedback)(?:/|$)|reset-password/server(?:/|$))`;
const nativeSitePath = new RegExp(nativeSitePattern);

export default defineConfig(async ({ command, mode }) => ({
  root: context.clientRoot,
  publicDir: context.publicRoot,
  cacheDir: `${context.cacheRoot}/client-vite`,
  plugins: [
    publicEnvironment({ context }),
    react(), tailwindcss(),
    ...await inspectionPlugins({ command, mode, surface: "client", applicationEntry: "/dev/main.tsx", context }),
    {
      name: "xsaas:client-native-documents",
      configureServer(server) {
        server.middlewares.use((request, response, next) => {
          const url = new URL(request.url ?? "/", `http://${request.headers.host}`);
          if (request.method !== "GET" || !request.headers.accept?.includes("text/html") || !nativeSitePath.test(url.pathname)) {
            next();
            return;
          }
          // Native host HTML must load its own Vite assets; keep the browser's cookie hostname.
          url.port = String(context.ports.host);
          response.writeHead(307, { Location: url.href });
          response.end();
        });
      },
    } satisfies Plugin,
  ],
  resolve: { alias: appAliases(context).vite, dedupe: ["react", "react-dom"] },
  server: {
    port: context.ports.client,
    strictPort: true,
    proxy: {
      "/api": { target, changeOrigin: false },
      "/auth": { target, changeOrigin: false },
      [nativeSitePattern]: { target, changeOrigin: false },
    },
  },
  build: { outDir: context.clientOutputRoot, emptyOutDir: true },
}));
