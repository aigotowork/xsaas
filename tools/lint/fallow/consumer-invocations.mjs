import { existsSync, globSync } from "node:fs";
import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parse } from "jsonc-parser";
import { commandSegments, commandWords, nodeSourceArguments, APPLICATION_LAUNCHER } from "./consumer-commands.mjs";

const COMMAND_PLAN = "packages/tooling/src/application/command-plan.mjs";
const STAGE_PLAN = "scripts/checks/stage-plan.mjs";
const APP_COMMAND = "packages/tooling/src/application/command.mjs";
const CHECK_RUNNER = "scripts/checks/run.mjs";
const STAGES = "scripts/checks/stages.mjs";
const BUILDER = "packages/tooling/src/codegen/build-api-clients.mjs";
const INTEGRATION = "packages/tooling/src/operations/run-integration-tests.mjs";
const DIAGNOSTICS = "tools/lint/governance/diagnostics.mjs";
const SANDBOX_RUNNER = "packages/tooling/src/promotion/stripe-sandbox/run.mjs";
const WIZARD = "packages/tooling/src/setup/ui/index.ts";
const CHECKOUT_DIRECTORY = "packages/tooling/src/promotion/stripe-sandbox/checkout-recovery/integration";
const SOURCE_FILE = /\.(?:[cm]?[jt]s|tsx)$/u;

/** Expand actual calls through snapshot-owned plans, independently of compiler P. */
export async function invokedConsumerSpecs({ root, commands, application, dependencies, nativeContext, contexts }) {
  const specs = [];
  let count = 0;
  function local(file) {
    const relative = path.relative(root, path.resolve(root, file)).split(path.sep).join("/");
    if (!relative || relative === ".." || relative.startsWith("../") || path.isAbsolute(relative)) {
      throw new Error(`Invoked input escapes its snapshot: ${file}`);
    }
    return relative;
  }
  function accepted(context) {
    return context ? nativeContext.kind === "application" && context.id === application?.id : nativeContext.kind === "repository";
  }
  async function snapshotModule(file) {
    dependencies.add(path.join(root, file));
    return import(pathToFileURL(path.join(root, file)).href);
  }
  function add({ input, tool, producer, include = [], files = [], ...extra }) {
    producer = local(producer);
    const includes = include.map(local);
    const exact = files.map(local);
    for (const file of [producer, ...includes.filter((value) => !/[?*{\[]/u.test(value)), ...exact]) {
      if (!existsSync(path.join(root, file))) {
        throw new Error(`Invoked source input does not exist: ${file}`);
      }
    }
    for (const file of [input.source, producer, ...exact]) {
      dependencies.add(path.join(root, file));
    }
    specs.push({ tool, consumer: input.source, producer, command: input.command, cwd: input.cwd, include: includes, files: exact, exclude: [], exports: {}, ...extra });
  }
  async function visit({ input, context, ancestry = [] }) {
    if (++count > 4096 || ancestry.length > 32) {
      throw new Error("Invocation plan exceeds its finite expansion bound.");
    }
    const tokens = [...(input.tokens ?? commandWords(input.command))];
    while (/^[A-Z_][A-Z_0-9]*=/u.test(tokens[0] ?? "")) {
      const [key, ...parts] = tokens.shift().split("=");
      input = { ...input, env: { ...input.env, [key]: parts.join("=") } };
    }
    const state = { input, context, ancestry, tokens };
    if (tokens[0] === "pnpm") {
      return packageInvocation(state);
    }
    if (tokens[0] === "sh" && tokens[1] === "-c") {
      for (const command of commandSegments(tokens[2])) {
        const expanded = commandWords(command).flatMap((word) => word === "$@" ? tokens.slice(4) : [word]);
        await visit({ input: { ...input, tokens: expanded, command }, context, ancestry });
      }
      return;
    }
    const node = tokens[0] === "node" || tokens[0] === process.execPath;
    const source = node ? nodeSourceArguments({ tokens }) : null;
    const entry = source ? local(path.resolve(root, input.cwd, tokens[source.index])) : null;
    const args = source ? tokens.slice(source.index + 1) : tokens.slice(1);
    if (!source?.testMode && [APPLICATION_LAUNCHER, APP_COMMAND].includes(entry)) {
      return applicationInvocation({ ...state, entry, args });
    }
    if (!source?.testMode && [CHECK_RUNNER, STAGES].includes(entry)) {
      return checkInvocation({ ...state, entry, args });
    }
    if (!accepted(context)) {
      return;
    }
    if (tokens[0] === "vitest") {
      vitestInvocation({ input, args });
    } else if (tokens[0] === "vinext") {
      await vinextInvocation({ input, args });
    } else if (source) {
      await nodeInvocation({ ...state, entry, args, files: source.files, testMode: source.testMode });
    } else if (tokens[0] === "stylelint" || tokens[0] === "oxlint") {
      await lintInputs({ input, tool: tokens[0], args });
    }
  }
  async function vinextInvocation({ input, args }) {
    const { vinextConfigInput } = await snapshotModule("tools/lint/fallow/vinext-inputs.mjs");
    const config = vinextConfigInput({ cwd: path.resolve(root, input.cwd), args });
    if (!config) {
      return;
    }
    const producer = await snapshotSourceFile(config);
    if (!SOURCE_FILE.test(producer)) {
      throw new Error(`Unsupported Vinext config source input: ${producer}`);
    }
    const foreign = Object.values(contexts ?? {}).some((role) => role.kind === "application"
      && (producer === role.namespace || producer.startsWith(role.namespace + "/"))
      && (nativeContext.kind !== "application" || role.namespace !== nativeContext.namespace));
    if (foreign) {
      throw new Error("Invoked Vinext config belongs to another application context.");
    }
    add({ input, tool: "command", producer, include: [producer], exports: { [producer]: ["default"] } });
  }
  async function packageInvocation({ input, context, ancestry, tokens }) {
    if (tokens[1] === "exec") {
      return visit({ input: { ...input, tokens: tokens.slice(2) }, context, ancestry });
    }
    const name = tokens[1] === "run" ? tokens[2] : tokens[1];
    const offset = tokens[1] === "run" ? 3 : 2;
    const file = local(path.resolve(root, input.cwd, "package.json"));
    dependencies.add(path.join(root, file));
    const manifest = JSON.parse(await readFile(path.join(root, file), "utf8"));
    const body = manifest.scripts?.[name];
    if (!body) {
      return;
    }
    const key = `${file}#${name}`;
    if (ancestry.includes(key)) {
      throw new Error(`Cyclic actual package command: ${key}`);
    }
    const segments = commandSegments(body);
    for (let index = 0; index < segments.length; index++) {
      const command = segments[index];
      const args = index === segments.length - 1 ? tokens.slice(offset) : [];
      await visit({ input: { ...input, source: file, command, tokens: [...commandWords(command), ...args] }, context, ancestry: [...ancestry, key] });
    }
  }
  async function applicationInvocation({ input, ancestry, entry, args }) {
    if (args[0] !== "--app" || !args[1] || /\$|`/u.test(args[1])) {
      // An argument-taking package alias is not an invocation with a selection.
      return;
    }
    if (nativeContext.kind === "application" && args[1] !== application.id) {
      return;
    }
    const context = application?.id === args[1] ? application : (await snapshotModule("packages/tooling/src/application/context.mjs")).resolveApplicationContext({ root, app: args[1] });
    if (contexts && !Object.values(contexts).some((role) => role.kind === "application" && path.resolve(root, role.namespace) === context.appRoot)) {
      throw new Error(`Invoked application has no canonical program role: ${context.id}`);
    }
    dependencies.add(path.join(context.appRoot, "package.json"));
    if (accepted(context)) {
      add({ input, tool: "command", producer: entry, include: [entry] });
    }
    const nested = { ...input, cwd: "." };
    if (entry === APPLICATION_LAUNCHER) {
      if (args[2] !== "--") {
        throw new Error("Application launcher invocation has no command boundary.");
      }
      return visit({ input: { ...nested, tokens: args.slice(3) }, context, ancestry });
    }
    const { applicationCommandInvocation, applicationCommandSequence } = await snapshotModule(COMMAND_PLAN);
    const sequence = applicationCommandSequence({ name: args[2] });
    if (sequence) {
      for (const name of sequence) {
        await applicationInvocation({ input: nested, ancestry, entry, args: [...args.slice(0, 2), name, ...args.slice(3)] });
      }
      return;
    }
    const clientTests = args[2] === "test:clients" ? globSync("packages/tests/*.test.mjs", { cwd: root }) : undefined;
    clientTests?.forEach((file) => dependencies.add(path.join(root, file)));
    const plan = applicationCommandInvocation({ context, name: args[2], args: args.slice(3), clientTests });
    if (plan) {
      await visit({ input: { ...nested, tokens: [plan.command, ...plan.args], cwd: plan.cwd ? local(plan.cwd) : "." }, context, ancestry });
    }
  }
  async function checkInvocation({ input, context, ancestry, entry, args }) {
    if (accepted(context)) {
      add({ input, tool: "command", producer: entry, include: [entry] });
    }
    if (entry === CHECK_RUNNER) {
      const index = args[0] === "--unit" ? 1 : 0;
      if (!/^\d+$/u.test(args[index] ?? "")) {
        throw new Error("Invoked supervisor has no bounded native command.");
      }
      return visit({ input: { ...input, tokens: args.slice(index + 1) }, context, ancestry });
    }
    const { gateStagePlan } = await snapshotModule(STAGE_PLAN);
    for (const stage of gateStagePlan({ gate: args[0], args: args.slice(1), context })) {
      await visit({ input: { ...input, tokens: [stage.command, ...stage.args] }, context: stage.repository ? undefined : context, ancestry });
    }
  }
  async function lintInputs({ input, tool, args }) {
    if (tool === "stylelint") {
      const config = optionValue({ args, names: ["--config", "-c"], fallback: "stylelint.config.mjs" });
      const file = local(path.resolve(root, input.cwd, config));
      add({ input, tool: "command", producer: file, include: [file], exports: { [file]: ["default"] } });
      return;
    }
    const selected = optionValue({ args, names: ["--config", "-c"], fallback: ".oxlintrc.json" });
    const configPath = path.resolve(root, input.cwd, selected);
    await snapshotSourceFile(configPath);
    dependencies.add(configPath);
    const errors = [];
    const config = parse(await readFile(configPath, "utf8"), errors);
    if (errors.length || !config) {
      throw new Error("Invalid snapshot Oxlint configuration.");
    }
    if (config.extends?.length) {
      throw new Error("Unmodeled snapshot Oxlint configuration inheritance.");
    }
    for (const plugin of config.jsPlugins ?? []) {
      const file = typeof plugin === "string" ? plugin : plugin.specifier;
      if (typeof file !== "string" || !/^\.\.?\//u.test(file)) {
        throw new Error("Unresolved snapshot Oxlint plugin input.");
      }
      const producer = await snapshotSourceFile(path.resolve(path.dirname(configPath), file));
      add({ input, tool: "command", producer, include: [producer], exports: { [producer]: ["default"] } });
    }
  }
  async function snapshotSourceFile(file) {
    const relative = local(file);
    const canonicalRoot = await realpath(root);
    const canonicalFile = await realpath(file);
    if (canonicalFile !== path.join(canonicalRoot, relative) || !(await stat(canonicalFile)).isFile()) {
      throw new Error(`Invoked input is not a canonical snapshot file: ${file}`);
    }
    return relative;
  }
  function optionValue({ args, names, fallback }) {
    let value = fallback;
    for (let index = 0; index < args.length; index++) {
      if (args[index] === "--") {
        break;
      }
      if (names.includes(args[index])) {
        value = args[++index];
      } else {
        const name = names.find((name) => args[index].startsWith(`${name}=`));
        if (name) {
          value = args[index].slice(name.length + 1);
        }
      }
    }
    if (typeof value !== "string" || !value || /^-|\$|`/u.test(value)) {
      throw new Error(`Invoked ${names[0].slice(2)} is not explicit.`);
    }
    return value;
  }
  function vitestInvocation({ input, args }) {
    const config = optionValue({ args, names: ["--config", "-c"] });
    add({ input, tool: "vitest", producer: path.resolve(root, input.cwd, config), env: input.env });
  }
  async function nodeTestFiles({ input, files }) {
    const selected = new Set();
    const cwd = path.resolve(root, input.cwd);
    for (const pattern of files) {
      if (!pattern || /^-|\$|`/u.test(pattern)) {
        throw new Error(`Node test input is not explicit: ${pattern}`);
      }
      // Shell-expanded argv and Node's quoted test patterns select the same
      // snapshot files; ordinary script argv never enters this branch.
      const relative = local(path.resolve(cwd, pattern));
      const matches = /[?*{\[]/u.test(relative) ? globSync(relative, { cwd: root }) : [relative];
      if (!matches.length) {
        throw new Error(`Invoked Node test pattern has no source inputs: ${pattern}`);
      }
      for (const match of matches) {
        const file = path.join(root, match);
        const canonical = await snapshotSourceFile(file);
        if (!SOURCE_FILE.test(canonical)) {
          throw new Error(`Unsupported Node test source input: ${canonical}`);
        }
        selected.add(canonical);
        if (selected.size > 4096) {
          throw new Error("Node test inputs exceed their finite expansion bound.");
        }
      }
    }
    return [...selected].sort();
  }
  async function nodeInvocation({ input, context, ancestry, entry, args, files, testMode }) {
    if (!testMode && !context && [SANDBOX_RUNNER, WIZARD, `${CHECKOUT_DIRECTORY}/run.ts`, `${CHECKOUT_DIRECTORY}/phase.ts`].includes(entry)) {
      throw new Error("Selected maintenance invocation requires an explicit canonical application launcher.");
    }
    if (!testMode && entry === BUILDER) {
      const surface = optionValue({ args, names: ["--surface"], fallback: "all" });
      add({ input, tool: "api-clients", producer: entry, surface });
    } else if (!testMode && entry === INTEGRATION) {
      dependencies.add(path.join(root, entry));
      const source = await readFile(path.join(root, entry), "utf8");
      const config = source.match(/const CONFIG_FILE = "([^"]+)";/u)?.[1];
      if (!config || !source.includes('["run", "--config", CONFIG_FILE,')) {
        throw new Error("Unsupported actual integration wrapper: " + entry);
      }
      add({ input, tool: "vitest", producer: config, env: input.env });
    } else {
      const sources = testMode ? await nodeTestFiles({ input, files }) : files;
      for (const file of sources) {
        if (SOURCE_FILE.test(file)) {
          const source = path.resolve(root, testMode ? "." : input.cwd, file);
          add({ input, tool: "command", producer: source, include: [source] });
        }
      }
      if (!testMode) {
        await plannedChildren({ input, context, ancestry, entry, args });
      }
    }
  }
  async function plannedChildren({ input, context, ancestry, entry, args }) {
    if (entry === DIAGNOSTICS) {
      await lintInputs({ input, tool: args[0], args: args.slice(1) });
    } else if (context && entry === "scripts/checks/unit.mjs") {
      const { planUnitChecks } = await snapshotModule(entry);
      for (const file of ["scripts/checks/application.mjs", "scripts/checks/unit-plan.mjs", STAGES, STAGE_PLAN]) {
        dependencies.add(path.join(root, file));
      }
      for (const stage of planUnitChecks({ application: context, args })) {
        await visit({ input: { ...input, tokens: [stage.command, ...stage.args] }, context, ancestry });
      }
    } else if (context && entry === SANDBOX_RUNNER) {
      const { sandboxChildInputs } = await snapshotModule("packages/tooling/src/promotion/stripe-sandbox/child-inputs.mjs");
      for (const file of Object.values(sandboxChildInputs({ root }))) {
        add({ input, tool: "command", producer: file, include: [file] });
      }
    } else if (context && entry === `${CHECKOUT_DIRECTORY}/run.ts`) {
      const { sandboxChildInputs } = await snapshotModule("packages/tooling/src/promotion/stripe-sandbox/child-inputs.mjs");
      const file = sandboxChildInputs({ root }).catalog;
      // Its Vitest children run in the external target. The local target-facing
      // operations below independently prove this snapshot's config consumption.
      add({ input, tool: "command", producer: file, include: [file] });
    } else if (context && entry === `${CHECKOUT_DIRECTORY}/phase.ts`) {
      const { checkoutRecoveryPhasePlan } = await snapshotModule(`${CHECKOUT_DIRECTORY}/phase-plan.mjs`);
      const phase = optionValue({ args, names: ["--phase"] });
      const plan = checkoutRecoveryPhasePlan({ application: context, phase });
      await snapshotSourceFile(plan.config);
      vitestInvocation({ input: { ...input, cwd: plan.cwd === root ? "." : local(plan.cwd) }, args: plan.args });
    } else if (context && entry === WIZARD) {
      const { wizardBuildInputs } = await snapshotModule("packages/tooling/src/setup/ui/build-inputs.mjs");
      const inputs = wizardBuildInputs();
      const producer = "packages/tooling/src/setup/ui/assets.ts";
      const files = await htmlModuleInputs({ html: inputs.html, rootDirectory: inputs.root });
      add({ input, tool: "command", producer, include: [producer, ...files] });
    } else if (!context && (entry === "tools/trace-performance/viewer/build.mjs"
        || (entry === "tools/trace-performance/viewer/verification/browser.mjs" && args.length === 0))) {
      await viewerChildren({ input });
    }
  }
  async function viewerChildren({ input }) {
    const { viewerInputs } = await snapshotModule("tools/trace-performance/viewer/inputs.mjs");
    const inputs = viewerInputs();
    const files = await htmlModuleInputs({ html: inputs.html, rootDirectory: path.dirname(inputs.html) });
    const config = local(inputs.configFile);
    add({ input, tool: "command", producer: config, include: [config, ...files], exports: { [config]: ["default"] } });
  }
  async function htmlModuleInputs({ html, rootDirectory }) {
    const document = await snapshotSourceFile(html);
    local(rootDirectory);
    dependencies.add(path.join(root, document));
    const text = (await readFile(html, "utf8")).replace(/<!--[\s\S]*?-->/gu, "");
    const sources = [];
    for (const match of text.matchAll(/<script\b([^>]*)>/giu)) {
      const attributes = match[1];
      const type = attributes.match(/(?:^|\s)type\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/iu);
      if ((type?.[1] ?? type?.[2] ?? type?.[3])?.trim().toLowerCase() !== "module") {
        continue;
      }
      const source = attributes.match(/(?:^|\s)src\s*=\s*["']([^"']+)["']/iu)?.[1];
      if (!source || /^(?:[\w+.-]+:|\/\/)|[?$`#*{\[]/u.test(source)) {
        throw new Error(`Unmodeled native HTML module input: ${document}`);
      }
      const file = source.startsWith("/") ? path.resolve(rootDirectory, "." + source) : path.resolve(path.dirname(html), source);
      sources.push(await snapshotSourceFile(file));
      dependencies.add(file);
    }
    if (!sources.length) {
      throw new Error(`Actual HTML has no native module input: ${document}`);
    }
    return [...new Set(sources)].sort();
  }
  for (const input of commands) {
    await visit({ input });
  }
  return specs;
}
