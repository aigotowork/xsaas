import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { resolveApplicationContext } from "./context.mjs";

const RESOLVER_URL = new URL("./register.mjs", import.meta.url).href;

/** Remove only application-owned selection and preloads for repository commands. */
export function repositoryEnvironment({ root, env = process.env }) {
  const result = { ...env };
  const resolvers = new Set([RESOLVER_URL]);
  for (const directory of [root, env.XSAAS_WORKSPACE_ROOT]) {
    if (typeof directory === "string" && path.isAbsolute(directory)) {
      resolvers.add(pathToFileURL(path.join(directory, "packages/tooling/src/application/register.mjs")).href);
    }
  }
  delete result.XSAAS_APP;
  delete result.XSAAS_APP_ROOT;
  delete result.XSAAS_WORKSPACE_ROOT;
  if (typeof env.NODE_OPTIONS === "string") {
    const words = env.NODE_OPTIONS.match(/"(?:\\.|[^"\\])*"|'[^']*'|\S+/gu) ?? [];
    const retained = [];
    for (let index = 0; index < words.length; index++) {
      const value = words[index].replace(/^["']|["']$/gu, "");
      const next = words[index + 1]?.replace(/^["']|["']$/gu, "");
      if (value === "--import" && resolvers.has(next)) {
        index++;
      } else if (!value.startsWith("--import=") || !resolvers.has(value.slice(9))) {
        retained.push(words[index]);
      }
    }
    result.NODE_OPTIONS = retained.join(" ");
  }
  return result;
}

/** Child environments preserve the selected app through Node, pnpm and import.meta.resolve. */
export function applicationEnvironment({ context, env = process.env }) {
  const resolverOption = `--import=${RESOLVER_URL}`;
  const nodeOptions = env.NODE_OPTIONS ?? "";
  return {
    ...env,
    XSAAS_APP: context.id,
    XSAAS_APP_ROOT: context.appRoot,
    XSAAS_WORKSPACE_ROOT: context.repoRoot,
    NODE_OPTIONS: nodeOptions.includes(resolverOption) ? nodeOptions : `${nodeOptions} ${resolverOption}`.trim(),
    PATH: `${path.join(context.repoRoot, "node_modules/.bin")}${path.delimiter}${env.PATH ?? ""}`,
  };
}

/** @param {{ app?: string; root?: string; command: string; args?: string[]; cwd?: string; env?: Record<string, string | undefined> }} input
 * @returns {Promise<number>} Native child exit under the selected application's supervision.
 */
export function launcher({ app, root, command, args = [], cwd, env = process.env }) {
  const context = resolveApplicationContext({ app, root });
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd: cwd ?? context.repoRoot,
      env: applicationEnvironment({ context, env }),
      stdio: "inherit",
    });
    const forward = (signal) => child.kill(signal);
    const terminate = () => forward("SIGTERM");
    const interrupt = () => forward("SIGINT");
    process.on("SIGTERM", terminate);
    process.on("SIGINT", interrupt);
    function finish(code) {
      process.off("SIGTERM", terminate);
      process.off("SIGINT", interrupt);
      resolve(code);
    }
    child.once("error", (error) => {
      process.stderr.write(`Unable to run ${command}: ${error.message}\n`);
      finish(127);
    });
    child.once("exit", (code, signal) => finish(code ?? (signal === "SIGINT" ? 130 : 143)));
  });
}
