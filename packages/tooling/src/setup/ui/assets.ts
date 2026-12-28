import { appAliases, resolveApplicationContext } from "../../application/context.mjs";
/** @aiPurpose Build disposable wizard assets and serve local frontend and tutorial files. */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createProcessor } from "@mdx-js/mdx";
import remarkGfm from "remark-gfm";

import { sendJson } from "./http.ts";
import { wizardBuildInputs } from "./build-inputs.mjs";

/** @aiPurpose Serve only the wizard document and recognized frontend asset paths.
 * @aiUsage Call after origin admission; inject the session token only into the root document.
 */
export function serveFrontend({
  request,
  response,
  url,
  assets,
  token,
}: {
  request: IncomingMessage;
  response: ServerResponse;
  url: URL;
  assets: string;
  token: string;
}): boolean {
  if (request.method !== "GET") {
    return false;
  }
  if (url.pathname === "/favicon.ico") {
    response.writeHead(204);
    response.end();
    return true;
  }
  if (
    url.pathname !== "/" &&
    !/^\/assets\/[a-zA-Z0-9_.-]+\.(?:js|css)$/.test(url.pathname)
  ) {
    return false;
  }
  try {
    const path = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
    const content = readFileSync(join(assets, path), "utf8");
    response.writeHead(200, {
      "Content-Type": path.endsWith(".html")
        ? "text/html; charset=utf-8"
        : path.endsWith(".css")
          ? "text/css; charset=utf-8"
          : "text/javascript; charset=utf-8",
    });
    response.end(
      url.pathname === "/"
        ? content.replace("__SETUP_TOKEN__", token)
        : content,
    );
  } catch {
    sendJson({ response, status: 404, data: { error: "not-found" } });
  }
  return true;
}

/** @aiPurpose Serve validated local tutorial Markdown AST and image paths.
 * @aiUsage Supply the host project root after origin admission; unmatched requests return false.
 */
export function serveGuide({
  request,
  response,
  url,
  projectRoot,
}: {
  request: IncomingMessage;
  response: ServerResponse;
  url: URL;
  projectRoot: string;
}): boolean {
  if (request.method === "GET" && /^\/guide-assets\/[a-zA-Z0-9_-]+\.(?:png|jpg|jpeg|webp|svg)$/.test(url.pathname)) {
    try {
      const filename = url.pathname.slice("/guide-assets/".length);
      const content = readFileSync(join(projectRoot, "docs/getting-started/assets", filename));
      const extension = filename.split(".").at(-1);
      const contentType = extension === "svg"
        ? "image/svg+xml"
        : extension === "jpg" || extension === "jpeg"
          ? "image/jpeg"
          : `image/${extension}`;
      response.writeHead(200, { "Content-Type": contentType });
      response.end(content);
    } catch {
      sendJson({ response, status: 404, data: { error: "guide-not-found" } });
    }
    return true;
  }
  if (request.method !== "GET" || url.pathname !== "/guide") {
    return false;
  }
  const path = url.searchParams.get("path") ?? "";
  if (!/^docs\/[a-zA-Z0-9/-]+\.md$/.test(path)) {
    sendJson({ response, status: 404, data: { error: "guide-not-found" } });
    return true;
  }
  try {
    const content = readFileSync(
      join(projectRoot, path),
      "utf8",
    );
    sendJson({
      response,
      data: {
        tree: createProcessor({
          format: "md",
          remarkPlugins: [remarkGfm],
        }).parse(content),
        path,
      },
    });
  } catch {
    sendJson({ response, status: 404, data: { error: "guide-not-found" } });
  }
  return true;
}

/** @aiPurpose Build an isolated wizard frontend into a disposable temporary directory.
 * @aiUsage The host removes successful builds on stop; failed builds are removed before rethrow.
 */
export async function buildWizard() {
  const inputs = wizardBuildInputs();
  const [{ build }, { default: react }] = await Promise.all([
    import("vite"),
    import("@vitejs/plugin-react"),
  ]);
  const directory = mkdtempSync(join(tmpdir(), "xsaas-setup-ui-"));
  try {
    await build({
      root: inputs.root,
      configFile: false,
      publicDir: false,
      envDir: directory,
      envPrefix: "SETUP_UI_PUBLIC_",
      logLevel: "error",
      plugins: [react()],
      resolve: { alias: appAliases(resolveApplicationContext()).vite },
      build: { outDir: directory, emptyOutDir: true, rollupOptions: { input: inputs.html } },
    });
    return directory;
  } catch (error) {
    rmSync(directory, { recursive: true, force: true });
    throw error;
  }
}
