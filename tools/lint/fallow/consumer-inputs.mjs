import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, globSync } from "node:fs";
import { readFile, readdir, realpath } from "node:fs/promises";
import { createRequire, registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parse as parseYaml } from "yaml";

import { APPLICATION_LAUNCHER, commandSegments, commandWords, launchedCommand, workflowCommands } from "./consumer-commands.mjs";
import { invokedConsumerSpecs } from "./consumer-invocations.mjs";

const SELF = fileURLToPath(import.meta.url);
const BUILDER = "packages/tooling/src/codegen/build-api-clients.mjs";
const PLAN = "packages/tooling/src/codegen/api-client-build-plan.mjs";

/** Resolve only actual invoked inputs in this snapshot. Compiler P is untouched. */
async function consumerInputs({ root, program, contexts }) {
  root = await realpath(root);
  const context = contexts?.[program];
  if (!context || !["application", "repository"].includes(context.kind)) {
    throw new Error(`Input provider requires a canonical native program context: ${program}`);
  }
  let application;
  const dependencies = new Set([SELF, path.join(root, "tools/lint/fallow/consumer-commands.mjs"), path.join(root, "tools/lint/fallow/consumer-invocations.mjs"), path.join(root, program), path.join(root, "tsconfig.json"), path.join(root, "package.json"), path.join(root, "pnpm-lock.yaml")]);
  for (const file of [".fallowrc.jsonc", ".fallowrc.json", "fallow.toml", ".fallow.toml"]) {
    if (existsSync(path.join(root, file))) {
      dependencies.add(path.join(root, file));
    }
  }
  const hooks = registerHooks({ load(url, loadContext, nextLoad) {
    if (url.startsWith("file:")) {
      const file = fileURLToPath(url);
      if (file.startsWith(`${root}/`) && !file.split(path.sep).includes("node_modules")) {
        dependencies.add(file);
      }
    }
    return nextLoad(url, loadContext);
  } });
  try {
  if (context.kind === "application") {
    const manifestPath = path.resolve(root, context.namespace, "package.json");
    localPath({ root, file: manifestPath });
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    const { resolveApplicationContext } = await import(pathToFileURL(path.join(root, "packages/tooling/src/application/context.mjs")).href);
    application = resolveApplicationContext({ root, app: manifest.xsaas?.id });
    if (application.appRoot !== path.resolve(root, context.namespace) || process.env.XSAAS_APP !== application.id || process.env.XSAAS_WORKSPACE_ROOT !== root) {
      throw new Error("Input provider must run through its canonical snapshot application launcher.");
    }
    dependencies.add(manifestPath);
  } else if (process.env.XSAAS_APP || process.env.XSAAS_APP_ROOT || process.env.XSAAS_WORKSPACE_ROOT) {
    throw new Error("Repository input evaluation cannot inherit an application selection.");
  }
  for (const name of ["context.mjs", "launcher.mjs", "run.mjs", "register.mjs"]) {
    dependencies.add(path.join(root, "packages/tooling/src/application", name));
  }
  const commands = await invocationSources({ root, app: application?.id, contexts, dependencies });
  const loads = [];
  const seen = new Set();
  const specs = await invokedConsumerSpecs({ root, commands, application, dependencies, nativeContext: context, contexts });
  for (const spec of specs) {
      const key = JSON.stringify(spec);
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      if (spec.tool === "vitest") {
        const loaded = loadConfigInputs({ root, spec });
        loaded.dependencies.forEach((file) => dependencies.add(path.join(root, file)));
        loads.push(loaded.load);
        const conditional = await conditionalTestInputs({ root, spec, dependencies });
        if (conditional) {
          loads.push(conditional);
        }
      } else if (spec.tool === "api-clients") {
        if (!application) {
          throw new Error("API client build inputs require an explicitly selected application.");
        }
        const { apiClientBuildPlan } = await import(pathToFileURL(path.join(root, PLAN)).href);
        dependencies.add(path.join(root, PLAN));
        const plan = apiClientBuildPlan({ application, surface: spec.surface });
        for (const inputPlan of plan) {
          dependencies.add(inputPlan.sdk.manifestPath);
          dependencies.add(inputPlan.cli.manifestPath);
          const entries = [...inputPlan.sdk.entryPoints, ...inputPlan.cli.entryPoints].map((file) => localPath({ root, file }));
          entries.forEach((file) => dependencies.add(path.join(root, file)));
          // Declaration include and copied assets describe build effects; they
          // do not make private source files or exports independently live.
          loads.push({ tool: spec.tool, consumer: spec.consumer, producer: BUILDER, command: spec.command, cwd: spec.cwd, include: entries, exclude: [], files: [], exports: Object.fromEntries(inputPlan.sdk.entryPoints.map((file) => [localPath({ root, file }), ["*"]])) });
        }
      } else {
        const { tool, consumer, producer, command, cwd, include, exclude, files, exports } = spec;
        loads.push({ tool, consumer, producer, command, cwd, include, exclude, files, exports });
      }
  }
  const identities = {};
  for (const file of [...dependencies].sort()) {
    const local = localPath({ root, file });
    if (await realpath(file) !== file) {
      throw new Error(`Provider input aliases another snapshot: ${local}`);
    }
    identities[local] = createHash("sha256").update(await readFile(file)).digest("hex");
  }
  return { version: 2, context, root, program, loads, dependencies: identities };
  } finally {
    hooks.deregister();
  }
}

async function invocationSources({ root, app, contexts, dependencies }) {
  const sources = [];
  dependencies.add(path.join(root, "tools/lint/fallow/workflow-values.mjs"));
  const selection = await releaseWorkflowSelection({ root, contexts, dependencies });
  const workflows = path.join(root, ".github/workflows");
  for (const entry of existsSync(workflows) ? (await readdir(workflows)).sort() : []) {
    if (!/\.ya?ml$/u.test(entry)) {
      continue;
    }
    const source = `.github/workflows/${entry}`;
    const file = path.join(root, source);
    dependencies.add(file);
    sources.push(...workflowCommands({ source, text: await readFile(file, "utf8"), app, ...selection }));
  }
  const manifests = new Set(["package.json"]);
  const workspace = path.join(root, "pnpm-workspace.yaml");
  if (existsSync(workspace)) {
    dependencies.add(workspace);
    const patterns = parseYaml(await readFile(workspace, "utf8")).packages;
    if (!Array.isArray(patterns) || patterns.some((pattern) => typeof pattern !== "string")) {
      throw new Error("Snapshot workspace packages must have finite source patterns.");
    }
    for (const directory of globSync(patterns.filter((pattern) => !pattern.startsWith("!")), { cwd: root, exclude: patterns.filter((pattern) => pattern.startsWith("!")).map((pattern) => pattern.slice(1)) })) {
      const file = path.join(directory, "package.json");
      if (existsSync(path.join(root, file))) {
        manifests.add(file);
      }
    }
  }
  for (const source of [...manifests].sort()) {
    dependencies.add(path.join(root, source));
    const manifest = JSON.parse(await readFile(path.join(root, source), "utf8"));
    for (const command of Object.values(manifest.scripts ?? {})) {
      for (const segment of commandSegments(command)) {
        sources.push({ source, command: segment, cwd: path.dirname(source), env: {} });
      }
    }
  }
  return sources;
}

async function releaseWorkflowSelection({ root, contexts, dependencies }) {
  const planModule = "packages/tooling/src/operations/release-output-plan.mjs";
  const producer = "packages/tooling/src/operations/release-command.mjs";
  if (!existsSync(path.join(root, planModule))) {
    return {};
  }
  if (await realpath(path.join(root, planModule)) !== path.join(root, planModule)) {
    throw new Error("Release selection producer aliases another snapshot.");
  }
  const { resolveApplicationContext } = await import(pathToFileURL(path.join(root, "packages/tooling/src/application/context.mjs")).href);
  const applications = [];
  for (const role of Object.values(contexts ?? {})) {
    if (role.kind !== "application") {
      continue;
    }
    const file = path.join(root, role.namespace, "package.json");
    const manifest = JSON.parse(await readFile(file, "utf8"));
    const application = resolveApplicationContext({ root, app: manifest.xsaas?.id });
    if (application.repoRoot !== root || application.appRoot !== path.resolve(root, role.namespace)) {
      throw new Error("Release selection does not match its canonical snapshot role.");
    }
    dependencies.add(file);
    applications.push(application);
  }
  dependencies.add(path.join(root, planModule));
  const { releaseCommandArguments, releaseGithubSelectionPlan } = await import(pathToFileURL(path.join(root, planModule)).href);
  function selectionOutputs({ command, cwd }) {
    const tokens = commandWords(command);
    const nested = cwd === "." ? launchedCommand({ tokens }) : [];
    if (nested[0] !== "node" || nested[1] !== producer) {
      return null;
    }
    const application = applications.find(({ id }) => id === tokens[3]);
    if (!application) {
      return null;
    }
    dependencies.add(path.join(root, producer));
    const { command: operation, values } = releaseCommandArguments({ args: nested.slice(2) });
    const outputs = releaseGithubSelectionPlan({ application, command: operation, github: values.github });
    return { outputs, producer, module: planModule };
  }
  return { applications, selectionOutputs };
}

async function conditionalTestInputs({ root, spec, dependencies }) {
  const planFile = path.join(root, "packages/tooling/src/build/promise-context-inputs.mjs");
  if (!existsSync(planFile)) {
    return null;
  }
  if (await realpath(planFile) !== planFile) {
    throw new Error("Test worker input plan aliases another snapshot.");
  }
  const { promiseContextWorkerInputs } = await import(pathToFileURL(planFile).href);
  const input = promiseContextWorkerInputs();
  if (input.format !== "esm" || input.moduleType !== "ESModule") {
    throw new Error("Unsupported native test Worker module contract.");
  }
  const producer = localPath({ root, file: input.loader });
  const worker = localPath({ root, file: input.entry });
  for (const file of [planFile, input.loader, input.entry]) {
    if (await realpath(file) !== file) {
      throw new Error("Test worker input aliases another snapshot.");
    }
    dependencies.add(file);
  }
  // This is a conditional capability edge, never another invocation root.
  return { tool: "test-loader", consumer: spec.consumer, producer, command: spec.command, cwd: spec.cwd, include: [worker], exclude: [], files: [], exports: { [worker]: ["default"] } };
}

function literalEnvironment(env) {
  // Secrets and unresolved Actions expressions are never made evaluation input.
  return Object.fromEntries(Object.entries(env).filter(([key, value]) => !["XSAAS_APP", "XSAAS_APP_ROOT", "XSAAS_WORKSPACE_ROOT", "NODE_OPTIONS"].includes(key) && typeof value === "string" && !/\$|`/u.test(value)));
}

function loadConfigInputs({ root, spec }) {
  const result = spawnSync(process.execPath, [SELF, "--config", JSON.stringify({ root, spec })], {
    cwd: root, env: { ...process.env, ...literalEnvironment(spec.env ?? {}) }, encoding: "utf8", timeout: 30_000, maxBuffer: 4 * 1024 * 1024,
  });
  if (result.error || result.status !== 0) {
    throw new Error(`Native config input evaluation failed (${spec.producer}): ${result.error?.message ?? result.stderr}`);
  }
  return JSON.parse(result.stdout);
}

function localPath({ root, file }) {
  const relative = path.relative(root, file).split(path.sep).join("/");
  if (relative === ".." || relative.startsWith("../") || path.isAbsolute(relative)) {
    throw new Error(`Input escapes analysis snapshot: ${file}`);
  }
  return relative || ".";
}

async function configInputs({ root, spec }) {
  const dependencies = new Set([spec.producer]);
  const hooks = registerHooks({ load(url, context, nextLoad) {
    if (url.startsWith("file:")) {
      const file = fileURLToPath(url);
      if (file.startsWith(`${root}/`) && !file.split(path.sep).includes("node_modules")) {
        dependencies.add(localPath({ root, file }));
      }
    }
    return nextLoad(url, context);
  } });
  try {
    const require = createRequire(path.join(root, "package.json"));
    const { loadConfigFromFile } = await import(pathToFileURL(require.resolve("vite")).href);
    const loaded = await loadConfigFromFile({ command: "serve", mode: "test", isSsrBuild: false, isPreview: false }, path.join(root, spec.producer), path.join(root, spec.cwd), "silent", undefined, "native");
    if (!loaded?.config?.test || loaded.config.test.projects) {
      throw new Error(`Unmodeled invoked test configuration: ${spec.producer}`);
    }
    const config = loaded.config;
    const test = config.test;
    const base = path.resolve(root, spec.cwd, config.root ?? ".", test.root ?? ".");
    const scan = path.resolve(base, test.dir ?? ".");
    const rules = ({ values, directory }) => {
      if (!Array.isArray(values) || values.some((value) => typeof value !== "string")) {
        throw new Error(`Unresolved native input rules: ${spec.producer}`);
      }
      return values.map((value) => localPath({ root, file: path.resolve(directory, value) }));
    };
    // No default all-tests fallback for missing/computed/unsupported includes.
    const include = rules({ values: test.include, directory: scan });
    const exclude = rules({ values: test.exclude ?? [], directory: scan });
    const files = rules({ values: [test.setupFiles ?? [], test.globalSetup ?? []].flat(), directory: base });
    loaded.dependencies.filter((file) => !file.split(path.sep).includes("node_modules")).forEach((file) => dependencies.add(localPath({ root, file })));
    files.forEach((file) => dependencies.add(file));
    return { load: { tool: spec.tool, consumer: spec.consumer, producer: spec.producer, command: spec.command, cwd: spec.cwd, include, exclude, files, exports: {} }, dependencies: [...dependencies].sort() };
  } finally {
    hooks.deregister();
  }
}

async function main() {
  if (process.argv[2] === "--config") {
    process.stdout.write(JSON.stringify(await configInputs(JSON.parse(process.argv[3]))));
    return;
  }
  if (process.argv[2] === "--selected") {
    process.stdout.write(JSON.stringify(await consumerInputs({ root: process.argv[3], program: process.argv[4], contexts: JSON.parse(process.argv[5]) })));
    return;
  }
  let bytes = "";
  for await (const chunk of process.stdin) {
    bytes += chunk.toString("utf8");
    if (bytes.length > 1024 * 1024) {
      throw new Error("Canonical input request exceeds its bound.");
    }
  }
  const request = JSON.parse(bytes);
  const root = await realpath(process.argv[2]);
  const program = process.argv[3];
  const context = request.contexts?.[program];
  if (request.version !== 2 || request.program !== program || !context) {
    throw new Error("Input provider requires canonical native execution roles.");
  }
  const { repositoryEnvironment } = await import(pathToFileURL(path.join(root, "packages/tooling/src/application/launcher.mjs")).href);
  const env = repositoryEnvironment({ root });
  const args = [SELF, "--selected", root, program, JSON.stringify(request.contexts)];
  if (context.kind === "application") {
    const manifestPath = path.resolve(root, context.namespace, "package.json");
    localPath({ root, file: manifestPath });
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    args.unshift(path.join(root, APPLICATION_LAUNCHER), "--app", manifest.xsaas?.id, "--", process.execPath);
  } else if (context.kind !== "repository") {
    throw new Error("Unknown canonical invocation role.");
  }
  const result = spawnSync(process.execPath, args, {
    cwd: root, env, encoding: "utf8", timeout: 110_000, maxBuffer: 8 * 1024 * 1024,
  });
  if (result.error || result.status !== 0) {
    throw new Error(`Selected input provider failed: ${result.error?.message ?? result.stderr}`);
  }
  process.stdout.write(result.stdout);
}

if (process.argv[1] && path.resolve(process.argv[1]) === SELF) {
  main().catch((error) => { process.stderr.write(`${error.stack ?? error}\n`); process.exitCode = 2; });
}
