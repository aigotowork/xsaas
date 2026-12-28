import { Command, Option } from "commander";
import { resolveContext, updateProfile, readSession } from "./config.mjs";
import { accessToken, login, logout, refreshSession, sessionSummary } from "./oauth.mjs";
import { operationInput } from "./inputs.mjs";
import { usageError, writeResult, reportError } from "./errors.mjs";

export async function runCli({ config, operations, sdkRuntime, argv = process.argv }) {
  const program = new Command().name(config.command).version(config.version).description(`${config.product} API client. Results go to stdout; diagnostics go to stderr.`)
    .option("--profile <name>", "Profile (ENV: PROFILE; default: selected profile or default)")
    .option("--endpoint <origin>", "HTTPS API origin (ENV: ENDPOINT; default: profile/product origin)")
    .option("--config <file>", "Profile config file (ENV: CONFIG; default: OS user config directory)")
    .option("--team <id>", "Default teamId path parameter (ENV: TEAM; default: unset)")
    .addOption(new Option("--format <format>", "Output format (ENV: FORMAT; default: json)").choices(["json", "text"]))
    .option("--timeout-seconds <seconds>", "Request timeout, 0 < seconds <= 3600 (ENV: TIMEOUT_SECONDS; default: 30)")
    .option("--token-stdin", "Read bearer API key from stdin; overrides token ENV/profile session")
    .addOption(new Option("--credential-store <store>", "Session storage (ENV: CREDENTIAL_STORE; default: file)").choices(["file"]))
    .exitOverride();
  program.configureHelp({ showGlobalOptions: true });
  program.configureOutput({ writeErr: (text) => process.stderr.write(text), writeOut: (text) => process.stdout.write(text), outputError: () => {} });
  program.addHelpText("after", `\nConfiguration precedence: product defaults < profile < ${config.envPrefix}_* environment < flags.\nUse --help at each command level. See README.md and COMMANDS.md in this package.\nExamples:\n  ${config.command} profiles set production --endpoint https://api.example.com\n  ${config.command} auth login\n  ${config.command} auth status --format json\n`);
  for (const operation of operations) {
    registerOperation({ program, operation, config, sdkRuntime });
  }
  registerAuthCommands({ program, config, operations, sdkRuntime });
  registerProfileCommands({ program, config, sdkRuntime });
  program.action(() => program.help());
  try {
    await program.parseAsync(argv);
  } catch (error) {
    if (["commander.helpDisplayed", "commander.help", "commander.version"].includes(error.code)) {
      return;
    }
    if (error.code?.startsWith("commander.")) {
      error.exitCode = 2;
    }
    reportError(error);
  }
}

function registerOperation({ program, operation, config, sdkRuntime }) {
  let group = program;
  for (const part of operation.command.slice(0, -1)) {
    let child = group.commands.find((command) => command.name() === part);
    if (!child) {
      child = group.command(part).description(`${part} operations`).action(() => child.help());
    }
    group = child;
  }
  const command = group.command(operation.command.at(-1)).description(operation.summary)
    .option("--input <json>", "Full JSON envelope: path/query/body/headers/cookie")
    .option("--input-file <file>", "Full JSON envelope from file, or - for stdin");
  if (operation.body) {
    command.option("--body <json>", "Complete JSON body").option("--body-file <file>", "JSON body from file, or - for stdin");
  }
  for (const field of operation.fields) {
    command.addOption(new Option(`--${field.flag} <value>`, `${field.location}.${field.name}${field.required ? " (required)" : ""}: ${field.description || describeType(field.schema)}`));
  }
  command.addHelpText("after", `\n${operation.description}\n\nHTTP: ${operation.method.toUpperCase()} ${operation.path}\nPath/query string flags take decoded literal values; the SDK encodes them once.\nArray/object flags take JSON. --input-file accepts complex/nullable input without flattening.\n`);
  command.action(async (_options, activeCommand) => {
    const options = activeCommand.optsWithGlobals();
    const context = await resolveContext({ config, options, sdkRuntime });
    const input = await operationInput({ operation, options: activeCommand.opts(), context });
    const requiresCredential = operation.security.length > 0
      && !operation.security.some((requirement) => Object.keys(requirement).length === 0);
    const token = requiresCredential ? await accessToken(context) : undefined;
    const client = sdkRuntime.createApiClient({ baseUrl: context.endpoint, token, timeoutMs: context.timeoutMs });
    const result = await operation.invoke({ ...input, client, throwOnError: true });
    output({ context, value: result.data });
  });
}

function registerAuthCommands({ program, config, operations, sdkRuntime }) {
  const auth = program.command("auth").description("Manage endpoint-bound credentials");
  auth.command("login").description("Authorize with a browser and S256 PKCE; no terminal prompts")
    .option("--client-id <id>", "Registered public client/CIMD URL (ENV: CLIENT_ID; default: profile or dynamic registration)")
    .option("--scopes <scopes>", "Space-separated requested scopes (ENV: SCOPES; default: package config)")
    .option("--browser", "Open system browser (ENV: BROWSER; default: true)")
    .option("--no-browser", "Print URL for a browser on the same machine")
    .action(async (_options, command) => {
      const options = command.optsWithGlobals();
      // Commander sets a true default for --no-browser; preserve ENV/profile precedence.
      if (command.getOptionValueSource("browser") === "default") {
        delete options.browser;
      }
      const context = await resolveContext({ config, options, sdkRuntime });
      output({ context, value: await login(context) });
    });
  auth.command("refresh").description("Refresh the selected endpoint's OAuth session").action(async (_options, command) => {
    const context = await resolveContext({ config, options: command.optsWithGlobals(), sdkRuntime });
    const session = await refreshSession({ context, force: true });
    output({ context, value: sessionSummary({ context, session }) });
  });
  auth.command("logout").description("Remove local credential and attempt remote revocation").action(async (_options, command) => {
    const context = await resolveContext({ config, options: command.optsWithGlobals(), sdkRuntime });
    output({ context, value: await logout(context) });
  });
  auth.command("status").description("Inspect the credential using the service when available")
    .option("--offline", "Read local status without contacting the endpoint")
    .action(async (options, command) => {
      const context = await resolveContext({ config, options: command.optsWithGlobals(), sdkRuntime });
      const session = await readSession(context);
      const summary = sessionSummary({ context, session });
      if (context.options.tokenStdin || context.environmentToken) {
        summary.kind = "bearer";
      }
      const inspect = operations.find((operation) => operation.id === "getCredential");
      if (!options.offline && inspect) {
        const token = await accessToken(context);
        const client = sdkRuntime.createApiClient({ baseUrl: context.endpoint, token, timeoutMs: context.timeoutMs });
        summary.credential = (await inspect.invoke({ client, throwOnError: true })).data;
      }
      output({ context, value: summary });
    });
}

function registerProfileCommands({ program, config, sdkRuntime }) {
  const profiles = program.command("profiles").description("Configure endpoints and defaults without storing API keys");
  profiles.command("list").description("List local profiles (no credentials)").action(async (_options, command) => {
    const context = await resolveContext({ config, options: command.optsWithGlobals(), sdkRuntime, requireEndpoint: false });
    output({ context, value: { currentProfile: context.store.currentProfile, profiles: context.store.profiles } });
  });
  profiles.command("set <name>").description("Create/update a profile with explicit defaults")
    .option("--browser <boolean>", "Persist true/false browser preference")
    .option("--client-id <id>", "Persist public OAuth client ID")
    .action(async (name, _options, command) => {
      const options = command.optsWithGlobals();
      const context = await resolveContext({ config, options: { ...options, profile: name }, sdkRuntime, requireEndpoint: false });
      const settings = {};
      for (const key of ["endpoint", "team", "format", "timeoutSeconds", "browser", "credentialStore", "clientId"]) {
        if (options[key] !== undefined) {
          settings[key] = key === "endpoint" ? context.endpoint : key === "timeoutSeconds" ? context.timeoutMs / 1000 : key === "browser" ? context.browser : options[key];
        }
      }
      await updateProfile({ context, name, settings });
      output({ context, value: { profile: name, settings: { ...context.profile, ...settings } } });
    });
  profiles.command("use <name>").description("Select an existing profile").action(async (name, _options, command) => {
    const context = await resolveContext({ config, options: command.optsWithGlobals(), sdkRuntime, requireEndpoint: false });
    if (!Object.hasOwn(context.store.profiles, name)) {
      throw usageError(`Unknown profile: ${name}. Create it with profiles set.`);
    }
    await updateProfile({ context, name, settings: {}, select: true });
    output({ context, value: { currentProfile: name } });
  });
  profiles.command("remove <name>").description("Remove profile settings; logout first to revoke its session").action(async (name, _options, command) => {
    const context = await resolveContext({ config, options: command.optsWithGlobals(), sdkRuntime, requireEndpoint: false });
    await updateProfile({ context, name, remove: true });
    output({ context, value: { profile: name, removed: true } });
  });
}

function describeType(schema) {
  return schema.enum ? `one of ${schema.enum.map((value) => JSON.stringify(value)).join(", ")}` : `${schema.type ?? "JSON"} value`;
}

function output({ context, value }) {
  if (context.format === "text") {
    process.stdout.write(`${typeof value === "string" ? value : JSON.stringify(value ?? null, null, 2)}\n`);
  } else {
    writeResult(value);
  }
}
