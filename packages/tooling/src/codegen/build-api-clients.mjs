import { resolveApplicationContext } from "../application/context.mjs";
import { createRequire, isBuiltin } from "node:module";
import { execFile } from "node:child_process";
import { chmod, copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify, parseArgs } from "node:util";
import { build } from "esbuild";
import { apiClientBuildPlan } from "./api-client-build-plan.mjs";

const application = resolveApplicationContext();
const ROOT = application.repoRoot;
const require = createRequire(path.join(ROOT, "packages/tooling/src/codegen/api-clients/package.json"));
const { values } = parseArgs({ options: { surface: { type: "string", default: "all" } } });
const inputs = apiClientBuildPlan({ application, surface: values.surface });
const runtimeRequire = createRequire(path.join(ROOT, "packages/cli-runtime/package.json"));
const commanderLicense = await readFile(path.join(path.dirname(runtimeRequire.resolve("commander")), "LICENSE"), "utf8");
const stagingRoot = path.join(application.cacheRoot, "api-clients");
await mkdir(stagingRoot, { recursive: true });
const staging = await mkdtemp(path.join(stagingRoot, "build-"));
const releases = [];
const replacements = [];
let removeStaging = true;
try {
  for (const input of inputs) {
    releases.push(...await buildSurface({ input, staging }));
  }
  await mkdir(path.join(staging, "previous"));
  for (const release of releases) {
    const backup = path.join(staging, "previous", path.basename(release.directory));
    await mkdir(path.dirname(release.destination), { recursive: true });
    let previous = false;
    try {
      await rename(release.destination, backup);
      previous = true;
    } catch (error) {
      if (error.code !== "ENOENT") {
        throw error;
      }
    }
    replacements.push({ destination: release.destination, backup, previous });
    await rename(release.directory, release.destination);
  }
  process.stderr.write(`Built SDK and CLI releases: ${releases.map((release) => path.relative(ROOT, release.destination)).join(", ")}.\n`);
} catch (error) {
  const recoveryErrors = [];
  for (const replacement of replacements.reverse()) {
    try {
      await rm(replacement.destination, { recursive: true, force: true });
      if (replacement.previous) {
        await rename(replacement.backup, replacement.destination);
      }
    } catch (recoveryError) {
      recoveryErrors.push(recoveryError);
    }
  }
  if (recoveryErrors.length) {
    removeStaging = false;
    throw new AggregateError(recoveryErrors, `Release recovery failed; retained previous artifacts in ${staging}.`, { cause: error });
  }
  throw error;
} finally {
  if (removeStaging) {
    await rm(staging, { recursive: true, force: true });
  }
}

async function buildSurface({ input, staging }) {
  const { surface, sdk, cli } = input;
  const sdkPackage = await preparePackage({ input: sdk, staging });
  const temporaryConfig = path.join(staging, `${surface}.tsconfig.json`);
  try {
    await writeFile(temporaryConfig, JSON.stringify({ compilerOptions: { target: "ES2022", module: "NodeNext", moduleResolution: "NodeNext", strict: true, declaration: true, emitDeclarationOnly: true, rootDir: sdk.declarations.rootDir, outDir: sdkPackage.directory, lib: ["ES2023", "DOM", "DOM.Iterable"], skipLibCheck: true, types: [] }, include: sdk.declarations.include }));
    const { stdout, stderr } = await promisify(execFile)(process.execPath, [path.join(path.dirname(require.resolve("typescript/package.json")), "bin/tsc"), "--project", temporaryConfig], { cwd: ROOT });
    process.stderr.write(stdout + stderr);
  } catch (error) {
    process.stderr.write(error.stdout ?? "");
    throw error;
  }
  await build({ entryPoints: sdk.entryPoints, outfile: path.join(sdkPackage.directory, sdkPackage.manifest.main), bundle: true, format: "esm", platform: "neutral", target: "es2022" });
  const cliPackage = await preparePackage({ input: cli, staging });
  const executable = path.resolve(cliPackage.directory, Object.values(cliPackage.manifest.bin)[0]);
  // Extensionless files inherit the host's module mode. A local require keeps the
  // bundle executable in both ESM and CommonJS directories.
  const { metafile } = await build({
    entryPoints: cli.entryPoints,
    outfile: executable,
    bundle: true,
    format: "cjs",
    platform: "node",
    target: "node22",
    packages: "bundle",
    metafile: true,
    banner: { js: `#!/usr/bin/env node\n/*! Commander\n${commanderLicense}\n*/\nvoid (async () => {\nconst { createRequire } = await import("node:module");\nconst require = createRequire(process.argv[1]);` },
    footer: { js: "})();" },
  });
  for (const output of Object.values(metafile.outputs)) {
    for (const dependency of output.imports) {
      if (dependency.external && !isBuiltin(dependency.path)) {
        throw new Error(`CLI bundle requires an external dependency: ${dependency.path}`);
      }
    }
  }
  await chmod(executable, 0o755);
  return [sdkPackage, cliPackage];
}

async function preparePackage({ input, staging }) {
  const manifest = JSON.parse(await readFile(input.manifestPath, "utf8"));
  const destination = path.resolve(input.sourceRoot, manifest.publishConfig.directory);
  const directory = path.join(staging, path.basename(input.sourceRoot));
  await mkdir(directory, { recursive: true });
  for (const filename of input.files) {
    await copyFile(path.join(input.sourceRoot, filename), path.join(directory, filename));
  }
  await writeFile(path.join(directory, "package.json"), `${JSON.stringify({ ...manifest, scripts: undefined, publishConfig: undefined }, null, 2)}\n`);
  return { directory, destination, manifest };
}
