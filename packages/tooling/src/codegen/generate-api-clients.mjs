import { resolveApplicationContext } from "../application/context.mjs";
import { createRequire } from "node:module";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, writeFile, mkdir, readdir, rm, cp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { parseArgs } from "node:util";
import { assertSurfaceIsolation, deriveOperations, oauthDefaults } from "./api-clients/openapi.mjs";

const application = resolveApplicationContext();
const ROOT = application.repoRoot;
const HEY_API_VERSION = "0.99.0";
const run = promisify(execFile);
const { values } = parseArgs({ options: { input: { type: "string" }, config: { type: "string" }, check: { type: "boolean" }, help: { type: "boolean" } } });
if (values.help) {
  process.stdout.write("Usage: node packages/tooling/src/application/command.mjs --app <id> generate:api-clients [--input envelope.json] [--config client.config.json] [--check]\n");
} else {
  await generate();
}

async function generate() {
  const config = JSON.parse(await readFile(path.resolve(application.clientsRoot, values.config ?? "client.config.json"), "utf8"));
  validateConfig(config);
  const raw = values.input ? await readFile(path.resolve(values.input), "utf8") : (await run(process.execPath, [path.join(ROOT, "packages/tooling/src/codegen/generate-openapi.mjs")], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 })).stdout;
  const envelope = JSON.parse(raw);
  if (!envelope.public?.openapi || !envelope.admin?.openapi) {
    throw new Error("Expected the OpenAPI producer's {public, admin} envelope.");
  }
  assertSurfaceIsolation({ publicDocument: envelope.public, adminDocument: envelope.admin });
  const require = createRequire(path.join(ROOT, "packages/tooling/src/codegen/api-clients/package.json"));
  const heyApiManifest = require.resolve("@hey-api/openapi-ts/package.json");
  const installed = JSON.parse(await readFile(heyApiManifest, "utf8"));
  const { createClient } = await import(pathToFileURL(path.join(path.dirname(heyApiManifest), installed.main)).href);
  if (installed.version !== HEY_API_VERSION) {
    throw new Error(`Generation requires @hey-api/openapi-ts ${HEY_API_VERSION}; found ${installed.version}.`);
  }
  const staging = await mkdtemp(path.join(tmpdir(), "api-consumers-"));
  try {
    for (const surface of ["public", "admin"]) {
      await generateSurface({ surface, document: envelope[surface], config, staging, createClient });
    }
    await publishConsumers(staging);
    process.stderr.write(values.check ? "Generated consumers match the OpenAPI envelope.\n" : "Generated separate SDK and CLI packages for both surfaces.\n");
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

async function generateSurface({ surface, document, config, staging, createClient }) {
  const privatePackage = surface === "admin";
  const sdkDirectory = privatePackage ? "admin-sdk" : "sdk";
  const cliDirectory = privatePackage ? "admin-cli" : "cli";
  const brand = { ...config, ...(privatePackage ? config.admin : {}), private: privatePackage };
  const sdk = path.join(staging, sdkDirectory);
  const cli = path.join(staging, cliDirectory);
  const operations = deriveOperations(document);
  await mkdir(path.join(sdk, "src"), { recursive: true });
  await mkdir(path.join(cli, "src"), { recursive: true });
  await createClient({ input: document, output: { path: path.join(sdk, "src/generated"), postProcess: [] }, plugins: ["@hey-api/typescript", "@hey-api/client-fetch", { name: "@hey-api/sdk", operations: { strategy: "flat", containerName: false, methodName: (name) => name } }] });
  await addImportExtensions(path.join(sdk, "src/generated"));
  await writeFile(path.join(sdk, "src/runtime.ts"), `// Generated copy of packages/tooling/src/codegen/api-clients/sdk-runtime.ts.template.\n${await readFile(path.join(ROOT, "packages/tooling/src/codegen/api-clients/sdk-runtime.ts.template"), "utf8")}`);
  await writeFile(path.join(sdk, "src/index.ts"), 'export * from "./generated/index.js";\nexport * from "./runtime.js";\nexport type { Client, Config } from "./generated/client/index.js";\n');
  await writeJson({ filename: path.join(sdk, "openapi.json"), value: document });
  await writeJson({ filename: path.join(sdk, "package.json"), value: packageManifest({ brand, kind: "sdk" }) });
  const cliConfig = cliConfiguration({ config, brand, document, operations, privatePackage });
  await writeFile(path.join(cli, "src/operations.ts"), `// Generated from this surface's OpenAPI operation metadata.\nimport * as sdk from "../../${sdkDirectory}/src/index.js";\nexport const sdkRuntime = { createApiClient: sdk.createApiClient, normalizeEndpoint: sdk.normalizeEndpoint };\nexport const operations = [\n${operations.map((operation) => `  { ...${JSON.stringify(operation)}, invoke: sdk.${operation.id} },`).join("\n")}\n];\n`);
  await writeJson({ filename: path.join(cli, "src/config.json"), value: cliConfig });
  await writeFile(path.join(cli, "src/index.ts"), 'import { runCli } from "../../../../../packages/cli-runtime/index.mjs";\nimport { operations, sdkRuntime } from "./operations.js";\nimport config from "./config.json";\nvoid runCli({ config, operations, sdkRuntime });\n');
  await writeJson({ filename: path.join(cli, "package.json"), value: packageManifest({ brand, kind: "cli" }) });
  await writeFile(path.join(cli, "COMMANDS.md"), `# ${brand.command} operations\n\nGenerated from OpenAPI. Use \`${brand.command} <group> <operationId> --help\` for schema-derived inputs.\n\n| Command | HTTP | Meaning |\n| --- | --- | --- |\n${operations.map((operation) => `| \`${brand.command} ${operation.command.join(" ")}\` | ${operation.method.toUpperCase()} ${operation.path} | ${operation.summary.replaceAll("|", "\\|")} |`).join("\n")}\n`);
  const example = exampleOperation(operations);
  for (const [directory, kind] of [[sdk, "sdk"], [cli, "cli"]]) {
    const template = example
      ? await readFile(path.join(ROOT, `packages/tooling/src/codegen/api-clients/${privatePackage && kind === "cli" ? "admin-cli" : kind}-readme.md`), "utf8")
      : `# ${kind === "sdk" ? brand.sdkPackage : brand.cliPackage}\n\nThis application selects no ${surface} operations. This generated package preserves the empty surface; no business commands or operation calls are available.\n`;
    const readme = template.replaceAll("{{EXAMPLE_OPERATION}}", example?.id ?? "")
      .replaceAll("{{EXAMPLE_COMMAND}}", example?.command.join(" ") ?? "")
      .replaceAll("{{SDK_PACKAGE}}", brand.sdkPackage).replaceAll("{{CLI_PACKAGE}}", brand.cliPackage)
      .replaceAll("{{COMMAND}}", brand.command).replaceAll("{{ENV}}", brand.envPrefix)
      .replaceAll("{{CONFIG_DIRECTORY}}", brand.configDirectory).replaceAll("{{APPLICATION}}", application.id);
    await writeFile(path.join(directory, "README.md"), readme);
  }
}

function cliConfiguration({ config, brand, document, operations, privatePackage }) {
  return { product: config.product, version: config.version, command: brand.command, envPrefix: brand.envPrefix, configDirectory: brand.configDirectory, endpoint: config.endpoint ?? document.servers?.[0]?.url ?? null, oauth: { ...oauthDefaults(document), ...config.oauth, scopes: config.oauth?.scopes ?? [...new Set(operations.flatMap((operation) => operation.security.flatMap((requirement) => Object.values(requirement).flat())))].sort() }, allowOAuth: !privatePackage };
}

async function publishConsumers(staging) {
  const differences = [];
  for (const directory of ["sdk", "cli", "admin-sdk", "admin-cli"]) {
    for (const entry of await readdir(path.join(staging, directory))) {
      const relative = `${directory}/${entry}`;
      const source = path.join(staging, relative);
      const target = path.join(application.clientsRoot, relative);
      if (values.check) {
        differences.push(...await compareTree({ source, target, relative }));
      } else {
        await rm(target, { recursive: true, force: true });
        await cp(source, target, { recursive: true });
      }
    }
  }
  if (differences.length) {
    throw new Error(`Generated consumers are stale; regenerate:\n${differences.join("\n")}`);
  }
}

function exampleOperation(operations) {
  return operations.find((operation) => operation.id === "getCredential") ?? operations.find((operation) => operation.method === "get" && !operation.body?.required && !operation.fields.some((field) => field.required)) ?? operations[0];
}

function validateConfig(config) {
  for (const brand of [config, config.admin]) {
    if (!brand || !/^[a-z][a-z0-9-]*$/.test(brand.command) || !/^[A-Z][A-Z0-9_]*$/.test(brand.envPrefix) || !/^[a-zA-Z0-9_-]+$/.test(brand.configDirectory) || !/^(@[a-z0-9._-]+\/)?[a-z0-9._-]+$/.test(brand.sdkPackage) || !/^(@[a-z0-9._-]+\/)?[a-z0-9._-]+$/.test(brand.cliPackage)) {
      throw new Error("Invalid explicit consumer package/command configuration.");
    }
  }
  if (!/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(config.version)) {
    throw new Error("Consumer version must be a semantic version.");
  }
  if (config.sdkPackage === config.admin.sdkPackage || config.cliPackage === config.admin.cliPackage || config.command === config.admin.command) {
    throw new Error("Public and private packages and commands must have distinct names.");
  }
}

function packageManifest({ brand, kind }) {
  return {
    name: kind === "sdk" ? brand.sdkPackage : brand.cliPackage,
    version: brand.version, private: brand.private, type: "module", license: "PolyForm-Noncommercial-1.0.0",
    engines: { node: ">=22.18.0" },
    files: kind === "sdk" ? ["index.js", "**/*.d.ts", "openapi.json", "README.md"] : [`${brand.command}-cli`, "README.md", "COMMANDS.md"],
    ...(kind === "sdk" ? { main: "./index.js", types: "./index.d.ts", exports: { ".": { types: "./index.d.ts", import: "./index.js" }, "./openapi.json": "./openapi.json" }, sideEffects: false } : { bin: { [brand.command]: `./${brand.command}-cli` } }),
    publishConfig: { directory: `../../.build/clients/${brand.command}-${kind}` },
    scripts: { build: `node ../../../../packages/tooling/src/application/command.mjs --app ${application.id} build:clients --surface ${brand.private ? "admin" : "public"}` },
  };
}

async function addImportExtensions(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await addImportExtensions(filename);
    } else if (entry.name.endsWith(".ts")) {
      const source = await readFile(filename, "utf8");
      const updated = source.replace(/(from\s+['"])(\.[^'"]+)(['"])/g, (_match, before, specifier, after) => `${before}${specifier.endsWith(".js") ? specifier : specifier + (specifier.endsWith("/client") || specifier.endsWith("/core") ? "/index.js" : ".js")}${after}`);
      await writeFile(filename, updated);
    }
  }
}

async function writeJson({ filename, value }) {
  await writeFile(filename, `${JSON.stringify(value, null, 2)}\n`);
}

async function compareTree({ source, target, relative }) {
  const sourceEntries = await readdir(source, { withFileTypes: true }).catch((error) => error.code === "ENOTDIR" ? null : Promise.reject(error));
  if (!sourceEntries) {
    const actual = await readFile(target, "utf8").catch(() => null);
    return actual === await readFile(source, "utf8") ? [] : [relative];
  }
  const targetNames = await readdir(target).catch(() => []);
  const differences = targetNames.filter((name) => !sourceEntries.some((entry) => entry.name === name)).map((name) => `${relative}/${name}`);
  for (const entry of sourceEntries) {
    differences.push(...await compareTree({ source: path.join(source, entry.name), target: path.join(target, entry.name), relative: `${relative}/${entry.name}` }));
  }
  return differences;
}
