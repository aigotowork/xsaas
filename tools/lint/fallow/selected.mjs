import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { parse } from "jsonc-parser";
import { snapshotPrograms } from "./programs.mjs";
import { resolveApplicationContext } from "../../../packages/tooling/src/application/context.mjs";

const SCHEMA_TIMEOUT_MS = 10_000;
const SCHEMA_MAX_BYTES = 8 * 1024 * 1024;

/** Select the native resolver and mutually exclusive application namespaces. */
export function selectedFallowConfig({ config, application, baseTsconfig, programs }) {
  const tsconfig = relative(application.repoRoot, join(application.appRoot, "tsconfig.json")).split(sep).join("/");
  if (tsconfig.startsWith("../") || isAbsolute(tsconfig)) {
    throw new Error("The selected TypeScript program must belong to the workspace.");
  }
  if (programs !== undefined && !programs.includes(tsconfig)) {
    throw new Error("The selected TypeScript program must belong to the declared solution.");
  }
  if (baseTsconfig !== undefined && (!baseTsconfig || isAbsolute(baseTsconfig) || baseTsconfig.split(/[\\/]/u).includes(".."))) {
    throw new Error("The historical TypeScript program must be relative to its own tree.");
  }
  return {
    ...config,
    resolve: { ...config.resolve, tsconfig, ...(programs === undefined ? {} : { programs }) },
    ...(baseTsconfig === undefined ? {} : { audit: { ...config.audit, baseTsconfig } }),
  };
}

/** Validate the selected launcher boundary and preserve native command arguments. */
export function parseSelectedArguments({ argv }) {
  const [binary, command, ...inputArgs] = argv;
  if (!binary || !isAbsolute(binary) || !["audit", "dead-code", "list", "architecture"].includes(command)) {
    throw new Error("Usage: selected.mjs /absolute/path/to/source-patched/fallow <audit|dead-code|list|architecture> [args...]");
  }
  const args = [];
  let baseTsconfig;
  for (let index = 0; index < inputArgs.length; index += 1) {
    const arg = inputArgs[index];
    if (arg === "--base-tsconfig" || arg.startsWith("--base-tsconfig=")) {
      if (command !== "audit" || baseTsconfig !== undefined) {
        throw new Error("Pass --base-tsconfig exactly once to audit.");
      }
      baseTsconfig = arg === "--base-tsconfig" ? inputArgs[++index] : arg.slice("--base-tsconfig=".length);
      if (!baseTsconfig || baseTsconfig.startsWith("--")) {
        throw new Error("Pass the historical tree's program path to --base-tsconfig.");
      }
    } else {
      args.push(arg);
    }
  }
  if (args.some((arg) => /^(?:--root|--config)(?:=|$)|^-[rc]/u.test(arg))) {
    throw new Error("The selected launcher owns --root and --config.");
  }
  return { binary, command, args, baseTsconfig };
}

function main() {
  const { binary, command, args, baseTsconfig } = parseSelectedArguments({ argv: process.argv.slice(2) });
  const schemaResult = spawnSync(binary, ["config-schema"], { encoding: "utf8", timeout: SCHEMA_TIMEOUT_MS, maxBuffer: SCHEMA_MAX_BYTES });
  if (schemaResult.error || schemaResult.status !== 0) {
    throw new Error("Unable to inspect the explicitly supplied Fallow config schema.", { cause: schemaResult.error });
  }
  const schema = JSON.parse(schemaResult.stdout);
  if (!schema.$defs?.ResolveConfig?.properties?.tsconfig || !schema.$defs?.ResolveConfig?.properties?.programs) {
    throw new Error("This Fallow binary lacks explicit program scope; use the disclosed native patch before selected analysis.");
  }
  if (baseTsconfig !== undefined && !schema.$defs?.AuditConfig?.properties?.baseTsconfig) {
    throw new Error("This Fallow binary lacks audit.baseTsconfig; apply the disclosed base-program patch.");
  }
  const application = resolveApplicationContext();
  const programs = snapshotPrograms({ readFile: (path) => readFileSync(join(application.repoRoot, path), "utf8") });
  const errors = [];
  const config = parse(readFileSync(join(application.repoRoot, ".fallowrc.jsonc"), "utf8"), errors);
  if (errors.length > 0) {
    throw new Error("The root Fallow configuration is invalid JSONC.");
  }
  if (Object.hasOwn(config.resolve ?? {}, "programContexts") && !schema.$defs?.ResolveConfig?.properties?.programContexts) {
    throw new Error("This Fallow binary lacks canonical program roles; use the disclosed native patch before selected analysis.");
  }
  const directory = mkdtempSync(join(tmpdir(), "xsaas-fallow-selected-"));
  try {
    const configPath = join(directory, "config.json");
    writeFileSync(configPath, JSON.stringify(selectedFallowConfig({ config, application, baseTsconfig, programs })));
    process.stderr.write(`[fallow] Source-patched 3.39.0; selected ${application.id}. Native namespace scope, verdict and completeness apply.\n`);
    const result = spawnSync(binary, [command, "--root", application.repoRoot, "--config", configPath, ...args], { cwd: application.repoRoot, stdio: "inherit" });
    if (result.error) {
      throw result.error;
    }
    process.exitCode = result.status ?? (result.signal === "SIGINT" ? 130 : 1);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
