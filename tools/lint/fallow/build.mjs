import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const DOWNLOAD_TIMEOUT_MS = 60_000;
const directory = dirname(fileURLToPath(import.meta.url));
const repository = resolve(directory, "../../..");

/** Verify the pinned public source before invoking its extraction or build. */
export function verifyArchive({ archive, expected }) {
  const actual = createHash("sha256").update(archive).digest("hex");
  if (actual !== expected) {
    throw new Error(`The Fallow source archive does not match the pinned SHA256: ${actual}`);
  }
}

async function main() {
  const { values, positionals } = parseArgs({ options: { archive: { type: "string" } }, allowPositionals: true });
  const [destination] = positionals;
  const workspaceRelative = destination ? relative(repository, destination) : "";
  if (positionals.length !== 1 || !isAbsolute(destination) || !(workspaceRelative === ".." || workspaceRelative.startsWith("../"))) {
    throw new Error("Usage: build.mjs /absolute/output/outside/workspace [--archive /absolute/pinned-archive.tar.gz]");
  }
  if (existsSync(destination)) {
    throw new Error("The toolchain destination must not already exist.");
  }
  const upstream = JSON.parse(readFileSync(join(directory, "upstream.json"), "utf8"));
  const archive = values.archive
    ? readFileSync(values.archive)
    : Buffer.from(await (await fetch(upstream.archive, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) })).arrayBuffer());
  verifyArchive({ archive, expected: upstream.archiveSha256 });
  mkdirSync(dirname(destination), { recursive: true });
  const work = mkdtempSync(join(dirname(destination), ".fallow-build-"));
  try {
    const source = join(work, "source");
    const output = join(work, "toolchain");
    const archivePath = join(work, "upstream.tar.gz");
    writeFileSync(archivePath, archive);
    mkdirSync(source);
    run({ command: "tar", args: ["-xzf", archivePath, "--strip-components=1", "-C", source] });
    for (const patch of upstream.patches) {
      run({ command: "git", args: ["apply", "--check", join(directory, patch)], cwd: source });
      run({ command: "git", args: ["apply", join(directory, patch)], cwd: source });
    }
    const semantic = join(source, upstream.semantic.path);
    verifyArchive({ archive: readFileSync(join(semantic, "package-lock.json")), expected: upstream.semantic.lockSha256 });
    for (const patch of upstream.semantic.patches) {
      run({ command: "git", args: ["apply", "--check", join(directory, patch)], cwd: semantic });
      run({ command: "git", args: ["apply", join(directory, patch)], cwd: semantic });
    }
    run({ command: process.execPath, args: ["--input-type=module", "-e", "const { generateTypeAwareProtocol } = await import('./scripts/generate-all.mjs'); generateTypeAwareProtocol(process.cwd());"], cwd: source });
    const target = process.env.CARGO_TARGET_DIR || join(work, "target");
    run({ command: "cargo", args: [`+${upstream.rust}`, "build", "--locked", "-p", "fallow-cli"], cwd: source, env: { ...process.env, CARGO_BUILD_JOBS: "4", CARGO_TARGET_DIR: target } });
    // The isolated upstream package owns this npm lock; workspace dependencies still use pnpm.
    run({ command: "npm", args: ["ci", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund"], cwd: semantic });
    mkdirSync(join(output, "bin"), { recursive: true });
    mkdirSync(join(output, "sidecar"));
    for (const binary of ["fallow", "fallow-program-audit"]) {
      copyFileSync(join(target, "debug", binary), join(output, "bin", binary));
      chmodSync(join(output, "bin", binary), 0o755);
    }
    for (const file of ["LICENSE", "package.json", "package-lock.json", "fallow-type-aware.mjs", "src", "node_modules"]) {
      cpSync(join(semantic, file), join(output, "sidecar", file), { recursive: true, verbatimSymlinks: true });
    }
    writeFileSync(join(output, "upstream.json"), JSON.stringify(upstream, null, 2));
    writeFileSync(join(output, "patches.json"), JSON.stringify(Object.fromEntries([...upstream.patches, ...upstream.semantic.patches].map((patch) => [patch, createHash("sha256").update(readFileSync(join(directory, patch))).digest("hex")])), null, 2));
    renameSync(output, destination);
    process.stdout.write(`[fallow] Built disclosed source-patched ${upstream.version} (${upstream.commit}) at ${destination}\n`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function run({ command, args, cwd, env = process.env }) {
  const result = spawnSync(command, args, { cwd, env, stdio: "inherit" });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(`${command} failed with status ${result.status ?? result.signal}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
