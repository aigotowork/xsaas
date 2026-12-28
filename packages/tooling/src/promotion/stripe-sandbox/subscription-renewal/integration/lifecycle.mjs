/** @aiPurpose Own generated renewal entry/config/capability only in a clean isolated local fixture. */
import { randomBytes } from "node:crypto";
import { lstat, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import { parse } from "jsonc-parser";
import { resolveSandboxApplication, sandboxBuildOutputs } from "../../isolation/application.mjs";
import { isSandboxPathInside, isIsolatedSandboxProjectRoot } from "../../isolation/paths.mjs";
import { sandboxRenewalOverlaySource } from "../overlay/source.ts";

const OWNERSHIP_FILE = ".promotion-renewal-owned.json";


export async function installSandboxRenewalFixture({ projectRoot, sourceRoot, authorityPath, runId, accountId }) {
  const source = await realpath(sourceRoot);
  const root = await isolatedRoot({ projectRoot, sourceRoot: source });
  if (await exists(authorityPath)) {
    return loadSandboxRenewalFixture({ projectRoot: root, sourceRoot: source, authorityPath, runId, accountId });
  }
  const authority = { runId, accountId, capability: randomBytes(32).toString("hex") };
  sandboxRenewalOverlaySource(authority);
  const application = resolveSandboxApplication({ projectRoot: root });
  for (const path of [...sandboxBuildOutputs(application), join(root, OWNERSHIP_FILE)]) {
    await assertLocalOutput({ root: application.appRoot, path });
    check(!await exists(path), "clean_isolated_build_required");
  }
  const record = { schemaVersion: 1, projectRoot: root, sourceRoot: source, authority, runStartedAtSeconds: Math.floor(Date.now() / 1000), authorityPath: resolve(authorityPath),
    wrapperPath: join(root, ".promotion-renewal-" + runId + ".ts"),
    configPath: join(root, ".promotion-renewal-" + runId + ".wrangler.json"),
    cacheDir: join(root, ".promotion-renewal-" + runId + ".cache") };
  const errors = [];
  const config = parse(await readFile(join(root, "wrangler.jsonc"), "utf8"), errors, { allowTrailingComma: true });
  check(errors.length === 0 && config.main === "./worker-entrypoint.ts", "original_entry_required");
  check(!await exists(record.cacheDir), "clean_isolated_build_required");
  const generated = { ...config, main: record.wrapperPath, routes: [], workers_dev: false,
    vars: { ...config.vars, PROMOTION_SANDBOX_RENEWAL_OWNER: runId } };
  const created = [];
  try {
    for (const [path, source] of [[record.authorityPath, JSON.stringify(record) + "\n"],
      [join(root, OWNERSHIP_FILE), JSON.stringify({ authorityPath: record.authorityPath, runId }) + "\n"],
      [record.wrapperPath, sandboxRenewalOverlaySource(authority)], [record.configPath, JSON.stringify(generated) + "\n"]]) {
      await writeFile(path, source, { mode: 0o600, flag: "wx" });
      created.push(path);
    }
  } catch (error) {
    for (const path of created.reverse()) {
      await rm(path);
    }
    throw error;
  }
  return record;
}

export async function loadSandboxRenewalFixture({ projectRoot, sourceRoot, authorityPath, runId, accountId }) {
  const record = JSON.parse(await readFile(authorityPath, "utf8"));
  check(typeof record.sourceRoot === "string", "fixture_scope");
  const source = await realpath(record.sourceRoot);
  check(source === record.sourceRoot && (sourceRoot === undefined || await realpath(sourceRoot) === source), "fixture_scope");
  const root = await isolatedRoot({ projectRoot, sourceRoot: source });
  check(record.schemaVersion === 1 && record.projectRoot === root && record.authorityPath === resolve(authorityPath)
    && record.authority.runId === runId && record.authority.accountId === accountId && Number.isSafeInteger(record.runStartedAtSeconds)
    && record.wrapperPath === join(root, ".promotion-renewal-" + runId + ".ts")
    && record.configPath === join(root, ".promotion-renewal-" + runId + ".wrangler.json")
    && record.cacheDir === join(root, ".promotion-renewal-" + runId + ".cache"), "fixture_scope");
  const owner = JSON.parse(await readFile(join(root, OWNERSHIP_FILE), "utf8"));
  check(owner.runId === runId && owner.authorityPath === record.authorityPath, "fixture_owner");
  check(await readFile(record.wrapperPath, "utf8") === sandboxRenewalOverlaySource(record.authority), "wrapper_drift");
  const config = JSON.parse(await readFile(record.configPath, "utf8"));
  check(config.main === record.wrapperPath && config.vars.PROMOTION_SANDBOX_RENEWAL_OWNER === runId
    && Array.isArray(config.routes) && config.routes.length === 0 && config.workers_dev === false, "config_drift");
  return record;
}

/** @aiUsage Stop preview and retain primary error/evidence before removing these run-owned generated outputs. */
export async function cleanupSandboxRenewalFixture(input) {
  const record = await loadSandboxRenewalFixture(input);
  const application = resolveSandboxApplication(record);
  const outputs = [...sandboxBuildOutputs(application), record.cacheDir];
  for (const path of outputs) {
    await assertLocalOutput({ root: application.appRoot, path });
  }
  for (const path of outputs) {
    await rm(path, { recursive: true, force: true });
  }
  for (const path of [record.wrapperPath, record.configPath, record.authorityPath, join(record.projectRoot, OWNERSHIP_FILE)]) {
    await rm(path);
  }
}

async function assertLocalOutput({ root, path }) {
  check(path !== root && isSandboxPathInside({ parent: root, child: path }), "generated_output_ownership");
  let current = root;
  for (const part of relative(root, path).split(sep)) {
    current = join(current, part);
    if (!await exists(current)) {
      return;
    }
    check(!(await lstat(current)).isSymbolicLink(), "generated_output_symlink");
  }
}

async function isolatedRoot({ projectRoot, sourceRoot }) {
  const root = await realpath(projectRoot);
  check(await isIsolatedSandboxProjectRoot({ projectRoot: root, sourceRoot }), "isolated_temporary_project_required");
  return root;
}

async function exists(path) {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") {
      return false;
    }
    throw error;
  }
}

function check(condition, code) {
  if (!condition) {
    throw new Error("sandbox_renewal_fixture:" + code);
  }
}
