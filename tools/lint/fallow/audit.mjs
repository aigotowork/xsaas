import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { snapshotPrograms } from "./programs.mjs";

const directory = dirname(fileURLToPath(import.meta.url));
const GIT_TIMEOUT_MS = 10_000;

function main() {
  const [toolchain, base = "main", ...extra] = process.argv.slice(2);
  if (!toolchain || !isAbsolute(toolchain) || extra.length > 0) {
    throw new Error("Usage: audit.mjs /absolute/disclosed-toolchain [original-base-ref]");
  }
  verifyToolchain(toolchain);
  const root = resolve(directory, "../../..");
  git({ root, args: ["rev-parse", "--verify", "--end-of-options", `${base}^{commit}`] });
  const headPrograms = snapshotPrograms({ readFile: (path) => existsSync(join(root, path)) ? readFileSync(join(root, path), "utf8") : null });
  const basePrograms = snapshotPrograms({ readFile: (path) => {
    const exists = spawnSync("git", ["cat-file", "-e", `${base}:${path}`], { cwd: root, timeout: GIT_TIMEOUT_MS, encoding: "utf8" });
    if (exists.error) {
      throw exists.error;
    }
    return exists.status === 0 ? git({ root, args: ["show", `${base}:${path}`] }) : null;
  } });
  const work = mkdtempSync(join(tmpdir(), "fallow-repository-audit-"));
  try {
    const request = join(work, "request.json");
    writeFileSync(request, JSON.stringify({ root, config: join(root, ".fallowrc.jsonc"), base, layout: { headPrograms, basePrograms }, typeAware: true }));
    process.stderr.write(`[fallow] Disclosed native repository program audit; base ${base}, head ${headPrograms.join(", ")}, historical ${basePrograms.join(", ")}. Per-program raw and completeness evidence retained.\n`);
    const result = spawnSync(join(toolchain, "bin/fallow-program-audit"), [request], {
      cwd: root,
      env: { ...process.env, FALLOW_TYPE_AWARE_BIN: join(toolchain, "sidecar/fallow-type-aware.mjs") },
      stdio: "inherit",
    });
    if (result.error) {
      throw result.error;
    }
    process.exitCode = result.status ?? (result.signal === "SIGINT" ? 130 : 1);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function verifyToolchain(toolchain) {
  const expected = JSON.parse(readFileSync(join(directory, "upstream.json"), "utf8"));
  const actual = JSON.parse(readFileSync(join(toolchain, "upstream.json"), "utf8"));
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error("The analysis artifact does not match the pinned upstream toolchain.");
  }
  const hashes = JSON.parse(readFileSync(join(toolchain, "patches.json"), "utf8"));
  for (const patch of [...expected.patches, ...expected.semantic.patches]) {
    if (hashes[patch] !== createHash("sha256").update(readFileSync(join(directory, patch))).digest("hex")) {
      throw new Error("The analysis artifact does not match the current disclosed patches.");
    }
  }
}

function git({ root, args }) {
  const result = spawnSync("git", args, { cwd: root, timeout: GIT_TIMEOUT_MS, encoding: "utf8" });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(`Unable to read the original audit base: ${result.stderr}`);
  }
  return result.stdout;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
