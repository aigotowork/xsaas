import path from "node:path";
import { findViteConfigPath } from "vinext/internal/utils/project";

// These are the same installed argument/root helpers used by Vinext's CLI.
const { findViteRoot, valueOptionName } = await import(new URL("./utils/vite-cli-invocation.js", import.meta.resolve("vinext")));

/** Discover the config of an actual native call without loading its plugins. */
// oxlint-disable-next-line project/no-unused-module-exports -- consumer-invocations.mjs loads this export from its immutable snapshot through snapshotModule.
export function vinextConfigInput({ cwd, args }) {
  const [command, ...nativeArgs] = args;
  if (!["build", "dev"].includes(command) || nativeArgs.some((arg) => ["--help", "-h", "--version", "-v"].includes(arg))) {
    return null;
  }
  const selection = findViteRoot(command, nativeArgs);
  if (!selection.shouldPreflight) {
    throw new Error("Unmodeled Vinext config invocation.");
  }
  let config;
  let count = 0;
  for (let index = 0; index < nativeArgs.length; index++) {
    const arg = nativeArgs[index];
    if (arg === "--") {
      break;
    }
    if (!["--config", "-c"].includes(valueOptionName(arg))) {
      continue;
    }
    count++;
    config = arg.includes("=") ? arg.slice(arg.indexOf("=") + 1) : nativeArgs[++index];
  }
  if (count > 1 || [selection.root, config].some((value) => value !== undefined && (!value || /\$|`/u.test(value)))) {
    throw new Error("Vinext config and root must be explicit and unambiguous.");
  }
  const file = config ? path.resolve(cwd, config) : findViteConfigPath(path.resolve(cwd, selection.root ?? "."));
  if (!file) {
    throw new Error("Invoked Vinext project has no native Vite config.");
  }
  return file;
}
