/** @aiPurpose Compose optional development Inspection without importing it into application builds. */
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { realpath } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadEnv, type Plugin } from "vite";
import { resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";

const PROJECT_ROOT = fileURLToPath(new URL("../../", import.meta.url));
const SURFACES = {
  app: { variable: "INSPECTION_APP_CONFIG", framework: "vinext" },
  client: { variable: "INSPECTION_CLIENT_CONFIG", framework: "vite" },
  admin: { variable: "INSPECTION_ADMIN_CONFIG", framework: "vite" },
  workbench: { variable: "INSPECTION_WORKBENCH_CONFIG", framework: "vite" },
} as const;

/** @aiPurpose Load the toolchain only for an explicitly configured development surface.
 * @aiUsage Pass Vite's command/mode and the actual HTML application entry for ordinary Vite hosts.
 */
export async function inspectionPlugins({ command, mode, surface, applicationEntry, context: providedContext }: {
  command: "serve" | "build";
  mode: string;
  surface: keyof typeof SURFACES;
  applicationEntry?: string;
  context?: ReturnType<typeof resolveApplicationContext>;
}): Promise<Plugin[]> {
  if (command !== "serve") {
    return [];
  }
  const context = providedContext ?? resolveApplicationContext({ root: PROJECT_ROOT });
  const environment = { ...loadEnv(mode, context.hostRoot, "INSPECTION_"), ...process.env };
  const sourceRoot = relative(context.repoRoot, context.appRoot).replaceAll("\\", "/");
  const includes = {
    app: [`${sourceRoot}/host/src/**/*.{jsx,tsx}`, "packages/saas-vinext/src/**/*.{jsx,tsx}", "packages/saas-client/src/**/*.{jsx,tsx}", "packages/saas-admin/src/**/*.{jsx,tsx}", "packages/ui/src/**/*.{jsx,tsx}"],
    client: [`${sourceRoot}/client/**/*.{jsx,tsx}`, "packages/saas-client/src/**/*.{jsx,tsx}", "packages/ui/src/**/*.{jsx,tsx}"],
    admin: [`${sourceRoot}/admin/**/*.{jsx,tsx}`, "packages/saas-admin/src/**/*.{jsx,tsx}", "packages/ui/src/**/*.{jsx,tsx}"],
    workbench: ["tools/design-system-workbench/prototype/**/*.{jsx,tsx}", "packages/ui/src/**/*.{jsx,tsx}"],
  };
  const selected = SURFACES[surface];
  const configFile = environment[selected.variable];
  if (!configFile) {
    return [];
  }
  const entry = environment.INSPECTION_PLUGIN_ENTRY;
  if (!entry || !isAbsolute(entry) || !isAbsolute(configFile)) {
    throw new Error("Inspection requires absolute INSPECTION_PLUGIN_ENTRY and private configuration paths; see tools/inspection/README.md.");
  }
  const [sourceRootPath, pluginPath, configurationPath] = await Promise.all([
    realpath(context.repoRoot), realpath(entry), realpath(configFile),
  ]);
  for (const file of [entry, configFile, pluginPath, configurationPath]) {
    if (pathWithin({ root: context.repoRoot, file }) || pathWithin({ root: sourceRootPath, file })) {
      throw new Error("Inspection plugin installation and private configuration must stay outside the repository, including symlink targets.");
    }
  }
  const toolchain = await import(/* @vite-ignore */ pathToFileURL(pluginPath).href);
  const host = toolchain.createRemoteDevelopmentHost({
    configFile,
    accessMode: "document-approval",
    approvalSocket: resolve(dirname(configFile), `${context.id}-${surface}.sock`),
    framework: selected.framework,
    sourceRoot: context.repoRoot,
    include: includes[surface],
    ...(applicationEntry ? { applicationEntry } : {}),
  });
  const plugins: Plugin[] = host.plugins;
  if (applicationEntry) {
    plugins.unshift({
      name: "xsaas:inspection-html-entry",
      enforce: "pre",
      transformIndexHtml: {
        order: "pre",
        handler: (html) => html.replace(/<script\b(?=[^>]*\stype=["']module["'])[^>]*\ssrc=(["'])([^"']+)\1[^>]*>\s*<\/script>/gu, (tag, _quote, source: string) => {
          const normalize = (entry: string) => entry.replace(/^(?:\.\/|\/)/u, "");
          return normalize(source) === normalize(applicationEntry) ? "" : tag;
        }),
      },
    });
  }
  return plugins;
}

function pathWithin({ root, file }: { root: string; file: string }): boolean {
  const path = relative(root, file);
  return path === "" || path !== ".." && !path.startsWith("../") && !isAbsolute(path);
}
