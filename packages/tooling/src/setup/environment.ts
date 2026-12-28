import { resolveApplicationContext } from "../application/context.mjs";
/** @aiPurpose Load private setup inputs before Node startup so native fetch and CLI children share proxy behavior. */
import { spawn, type ChildProcess } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import type { ConfigEnvironment } from "@xsaas/app/config/contracts.ts";
import { getConfigDefinitions } from "@xsaas/app/config/definitions.ts";

const PROJECT_ROOT = resolveApplicationContext().hostRoot;
const ENV_FILE_LIMIT = 1024 * 1024;
/** @aiPurpose Derive supported proxy families from canonical local definitions. @aiUsage Lowercase aliases share the uppercase family's precedence and execution rules. */
export const SETUP_PROXY_NAMES = getConfigDefinitions().filter((definition) => definition.group === "proxy" && definition.name === definition.name.toUpperCase()).map((definition) => definition.name);
const LOOPBACK_BYPASS = ["localhost", "127.0.0.1", "::1", "[::1]"];
const BOOTSTRAP_MARKER = "SETUP_INTERNAL_PROXY_BOOTSTRAPPED";

/** @aiPurpose Build a fresh child environment using private inputs and inherited process precedence. @aiUsage Pass to spawn before Node startup; Node 24.5+ fetch consumes NODE_USE_ENV_PROXY, and CLI children consume normalized proxy variables. Never serialize this result. */
export function getSetupExecutionEnvironment({ projectRoot = PROJECT_ROOT, environment = process.env }: SetupEnvironmentOptions = {}): ConfigEnvironment {
  const local = readSetupLocalEnvironment(projectRoot);
  const result = { ...local, ...environment };
  for (const name of SETUP_PROXY_NAMES) {
    const lower = name.toLowerCase();
    const value = environment[lower] ?? environment[name] ?? local[lower] ?? local[name];
    if (value !== undefined) {
      if (!isSetupProxyValue({ name, value })) {
        throw new Error("Invalid local proxy configuration; review the HTTP(S) listener and port.");
      }
      result[name] = value;
      result[lower] = value;
    }
  }
  const bypass = new Set((result.NO_PROXY ?? "").split(",").map((host) => host.trim()).filter(Boolean));
  for (const host of LOOPBACK_BYPASS) {
    bypass.add(host);
  }
  result.NO_PROXY = [...bypass].join(",");
  result.no_proxy = result.NO_PROXY;
  result.NODE_USE_ENV_PROXY = "1";
  return result;
}

/** @aiPurpose Accept only proxy protocols supported by native Node and setup child commands. @aiUsage Reuse for editing and execution; failures must not echo credential-bearing proxy values. */
export function isSetupProxyValue({ name, value }: { name: string; value: string }): boolean {
  if (!value || name.toUpperCase() === "NO_PROXY" || !SETUP_PROXY_NAMES.includes(name.toUpperCase())) {
    return true;
  }
  try {
    const url = new URL(value);
    return !/[\r\n]/.test(value) && ["http:", "https:"].includes(url.protocol) && url.pathname === "/" && !url.search && !url.hash;
  } catch {
    return false;
  }
}

/** @aiPurpose Read the ignored private file while rejecting symlinks and oversized files. @aiUsage Values are server-only and may contain secrets; callers must project or mask them before returning data. */
export function readSetupLocalEnvironment(projectRoot: string): Record<string, string> {
  const path = join(projectRoot, ".env");
  try {
    const file = lstatSync(path);
    if (!file.isFile() || file.size > ENV_FILE_LIMIT) {
      throw new Error("Private settings file is unavailable.");
    }
    return Object.fromEntries(Object.entries(parseEnv(readFileSync(path, "utf8"))).filter((entry): entry is [string, string] => entry[1] !== undefined));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return {};
    }
    throw new Error("Unable to read the local .env file.", { cause: error });
  }
}

/** @aiPurpose Restart the native CLI once with private proxy values available at Node startup. @aiUsage Call before runSetup; undefined means run in this child (or help mode). Preserve the optional UI report pipe, credentials only in env, and terminal/exit behavior. */
export function restartSetupWithEnvironment({ entrypoint, argv = process.argv.slice(2), projectRoot = PROJECT_ROOT }: { entrypoint: string; argv?: string[]; projectRoot?: string }): Promise<number | undefined> {
  if (process.env[BOOTSTRAP_MARKER] === "1") {
    delete process.env[BOOTSTRAP_MARKER];
    return Promise.resolve(undefined);
  }
  if (argv.includes("--help") || argv.includes("-h")) {
    return Promise.resolve(undefined);
  }
  const env = { ...getSetupExecutionEnvironment({ projectRoot }), [BOOTSTRAP_MARKER]: "1" };
  const args = [...process.execArgv];
  if (!args.includes("--use-env-proxy")) {
    args.push("--use-env-proxy");
  }
  return new Promise((resolve) => {
    const child: ChildProcess = spawn(process.execPath, [...args, entrypoint, ...argv], {
      cwd: process.cwd(),
      // @ts-expect-error Worker augmentation requires deployment keys that native Node child environments may omit.
      env,
      stdio: ["inherit", "inherit", "inherit", process.env.SETUP_UI_REPORT_FD === "3" ? 3 : "ignore"],
      windowsHide: true,
    });
    function interrupt() {
      child.kill("SIGINT");
    }
    function terminate() {
      child.kill("SIGTERM");
    }
    function cleanup() {
      process.off("SIGINT", interrupt);
      process.off("SIGTERM", terminate);
    }
    process.on("SIGINT", interrupt);
    process.on("SIGTERM", terminate);
    child.once("error", () => {
      cleanup();
      console.error("Unable to start setup with the local execution environment.");
      resolve(1);
    });
    child.once("close", (code, signal) => {
      cleanup();
      resolve(code ?? (signal === "SIGINT" ? 130 : signal === "SIGTERM" ? 143 : 1));
    });
  });
}

interface SetupEnvironmentOptions {
  projectRoot?: string;
  environment?: ConfigEnvironment;
}
