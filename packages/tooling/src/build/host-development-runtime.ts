/** @aiPurpose Select isolated native development inputs without changing application defaults or build/preview behavior. */
import { lstatSync, realpathSync } from "node:fs";
import { basename, dirname, isAbsolute, relative, resolve, sep } from "node:path";
import type { ConfigEnv } from "vite";
import type { resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";

/** @aiUsage Called by the native host Vite config; overrides are Node launcher inputs, not Worker configuration fields. */
export function resolveHostDevelopmentRuntime({ context, command, isPreview = false, environment = process.env }: {
  context: Pick<ReturnType<typeof resolveApplicationContext>, "cacheRoot" | "localStateRoot" | "wranglerConfigPath">;
  command: ConfigEnv["command"];
  isPreview?: ConfigEnv["isPreview"];
  environment?: HostDevelopmentEnvironment;
}): { configPath: string; stateRoot: string } {
  const defaults = { configPath: context.wranglerConfigPath, stateRoot: context.localStateRoot };
  if (command !== "serve" || isPreview) {
    return defaults;
  }

  const stateRoot = resolveDevelopmentPath({
    value: environment.XSAAS_DEV_STATE_ROOT,
    name: "XSAAS_DEV_STATE_ROOT",
    cacheRoot: context.cacheRoot,
  }) ?? defaults.stateRoot;
  const configPath = resolveDevelopmentPath({
    value: environment.CLOUDFLARE_VITE_WRANGLER_CONFIG_PATH,
    name: "CLOUDFLARE_VITE_WRANGLER_CONFIG_PATH",
    cacheRoot: context.cacheRoot,
  }) ?? defaults.configPath;
  return { configPath, stateRoot };
}

function resolveDevelopmentPath({ value, name, cacheRoot }: { value: string | undefined; name: string; cacheRoot: string }): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const root = resolve(cacheRoot);
  const path = resolve(value);
  if (!isAbsolute(value) || !isStrictDescendant({ root, target: path })) {
    throw new Error(`${name} must be an absolute strict descendant of the selected application's cache directory.`);
  }

  const actualRoot = resolveExistingPath(root);
  const actualPath = resolveExistingPath(path);
  if (actualRoot !== root || !isStrictDescendant({ root: actualRoot, target: actualPath })) {
    throw new Error(`${name} must stay inside the selected application's cache directory after resolving filesystem links.`);
  }
  return path;
}

function isStrictDescendant({ root, target }: { root: string; target: string }): boolean {
  const path = relative(root, target);
  return path !== "" && path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}

// New state directories need not exist yet; resolve their nearest existing ancestor so links
// cannot redirect native persistence or config reads outside the selected cache.
function resolveExistingPath(path: string): string {
  if (lstatSync(path, { throwIfNoEntry: false })) {
    return realpathSync(path);
  }
  const parent = dirname(path);
  if (parent === path) {
    throw new Error("Cannot resolve the development path's filesystem boundary.");
  }
  return resolve(resolveExistingPath(parent), basename(path));
}

// The native dictionary accepts process.env without inheriting required application Worker fields.
interface HostDevelopmentEnvironment extends NodeJS.Dict<string> {
  XSAAS_DEV_STATE_ROOT?: string;
  CLOUDFLARE_VITE_WRANGLER_CONFIG_PATH?: string;
}
