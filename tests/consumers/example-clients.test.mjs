import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { access, constants, copyFile, glob, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { resolveApplicationContext } from "../../packages/tooling/src/application/context.mjs";
import { deriveOperations } from "../../packages/tooling/src/codegen/api-clients/openapi.mjs";
import { detachedEnvironment } from "../../packages/tests/consumer-environment.mjs";

const CHILD_TIMEOUT_MS = 60_000;
const application = resolveApplicationContext();
const config = JSON.parse(await readFile(path.join(application.clientsRoot, "client.config.json"), "utf8"));

void test("Example public archives support detached SDK and standalone CLI consumers", { timeout: 110_000 }, async (t) => {
  assert.equal(application.id, "example", "Select the Example application for this consumer suite.");
  const [sdk, cli, cliConfig] = await Promise.all([
    readRelease({ source: "sdk", expectedName: config.sdkPackage }),
    readRelease({ source: "cli", expectedName: config.cliPackage }),
    readJson(path.join(application.clientsRoot, "cli/src/config.json")),
  ]);
  for (const key of ["product", "version", "command", "envPrefix", "configDirectory"]) {
    assert.equal(cliConfig[key], config[key]);
  }
  const document = await readJson(path.join(sdk.directory, "openapi.json"));
  assert.deepEqual(document, await readJson(path.join(application.clientsRoot, "sdk/openapi.json")));
  const operations = deriveOperations(document);
  assert.deepEqual(operations.map((operation) => operation.id), ["listExampleArticles"]);
  const [operation] = operations;
  assert.equal(operation.method, "get");
  assert.equal(operation.path, "/api/v1/articles");
  assert.deepEqual(operation.fields, []);
  assert.equal(operation.body, undefined);
  assert.deepEqual(operation.security, []);
  const responses = document.paths[operation.path].get.responses;
  assert.ok(responses["429"], "The fixture refusal must be declared by the shipped operation.");
  assert.equal(responses["200"].content["application/json"].schema.properties.observedAt.type, "string");
  assert.equal(responses["200"].content["application/json"].schema.properties.observedAt.format, "date-time");
  assert.deepEqual(Object.keys(cli.manifest.bin), [cliConfig.command]);
  const entry = cli.manifest.bin[cliConfig.command];
  assert.equal(path.extname(entry), "");

  const directory = await mkdtemp(path.join(tmpdir(), "example-consumers-"));
  const server = createServer();
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => {
      server.close(resolve);
    });
    await rm(directory, { recursive: true, force: true });
  });
  const relative = path.relative(application.repoRoot, directory);
  assert.ok(relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative), "Consumers must live outside the workspace.");
  const consumer = path.join(directory, "installed");
  const cache = path.join(directory, "empty-npm-cache");
  await Promise.all([mkdir(consumer), mkdir(cache)]);
  await writeFile(path.join(consumer, "package.json"), JSON.stringify({ type: "module", private: true }));
  const installedCli = path.join(consumer, "node_modules", cli.manifest.name, entry);

  await t.test("existing archives install offline with no dependencies or source fallback", async () => {
    assert.deepEqual(await readdir(cache), []);
    const result = await run({
      command: "npm",
      args: ["install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund", "--no-package-lock", sdk.archive, cli.archive],
      cwd: consumer,
      env: { npm_config_cache: cache },
    });
    assert.equal(result.code, 0, result.stdout + result.stderr);
    const lock = await readJson(path.join(consumer, "node_modules/.package-lock.json"));
    assert.deepEqual(Object.keys(lock.packages).sort(), [sdk, cli].map((release) => `node_modules/${release.manifest.name}`).sort());
    for (const release of [sdk, cli]) {
      await assertInstalledRelease({ release, installed: path.join(consumer, "node_modules", release.manifest.name) });
    }
  });

  const payload = {
    application: application.id,
    observedAt: "2026-11-07T12:34:56.789Z",
    articles: [
      { id: "consumer-article", title: "Published article", description: "A complete article projection.", pathname: "/articles/consumer-article" },
      { id: "consumer-unicode", title: "独立消费", description: "Unicode survives the REST wire.", pathname: "/articles/consumer-unicode" },
    ],
  };
  const problem = {
    type: "urn:fixture:rate-limited",
    title: "Too Many Requests",
    status: 429,
    code: "RATE_LIMITED",
    detail: "The consumer fixture quota is exhausted.",
    requestId: "example-consumer-request",
    retryAfter: 17,
  };
  const requests = [];
  let rateLimited = false;
  server.on("request", async (request, response) => {
    let body = "";
    for await (const chunk of request) {
      body += chunk;
    }
    requests.push({ method: request.method, path: request.url, authorization: request.headers.authorization, body });
    if (request.method !== operation.method.toUpperCase() || request.url !== operation.path) {
      response.writeHead(404, { "Content-Type": "application/json" }).end(JSON.stringify({ detail: "Unexpected consumer request." }));
    } else if (rateLimited) {
      response.writeHead(problem.status, { "Content-Type": "application/problem+json", "Retry-After": String(problem.retryAfter) }).end(JSON.stringify(problem));
    } else {
      response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(payload));
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const endpoint = `http://127.0.0.1:${address.port}`;
  await writeFile(path.join(consumer, "wire.json"), JSON.stringify({ endpoint, payload, problem }));
  await writeFile(path.join(consumer, "sdk-consumer.mjs"), sdkConsumerSource({ sdk, operation }));

  await t.test("installed bare SDK import and strict declarations preserve the real REST contract", async () => {
    const before = requests.length;
    const result = await run({ args: ["sdk-consumer.mjs", "success"], cwd: consumer });
    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "");
    assertRequests({ requests, before, count: 2, operation });
    await writeFile(path.join(consumer, "consumer.ts"), `import { createApiClient, ${operation.id}, type ListExampleArticlesResponse } from ${JSON.stringify(sdk.manifest.name)};
const client = createApiClient({ baseUrl: ${JSON.stringify(endpoint)} });
const result = await ${operation.id}({ client, throwOnError: true });
const response: ListExampleArticlesResponse = result.data;
const observedAt: string = response.observedAt;
const applicationName: string = response.application;
const article = response.articles[0];
const fields: [string, string, string, string] = [article.id, article.title, article.description, article.pathname];
// @ts-expect-error REST timestamps remain ISO strings in generated SDK types.
const nativeDate: Date = result.data.observedAt;
// @ts-expect-error endpoint must be a string.
createApiClient({ baseUrl: 42 });
void [observedAt, applicationName, fields, nativeDate];
`);
    const require = createRequire(path.join(application.repoRoot, "packages/tooling/src/codegen/api-clients/package.json"));
    const tsc = path.join(path.dirname(require.resolve("typescript/package.json")), "bin/tsc");
    const types = await run({ args: [tsc, "--noEmit", "--strict", "--module", "NodeNext", "--target", "ES2022", "--skipLibCheck", "consumer.ts"], cwd: consumer });
    assert.equal(types.code, 0, types.stdout + types.stderr);
  });

  await t.test("installed and copied extensionless CLIs execute offline and call the anonymous article API", async () => {
    const invalidConfig = path.join(directory, "invalid-profile.json");
    await writeFile(invalidConfig, "not JSON");
    const beforeHelp = requests.length;
    const executables = [{ executable: installedCli, cwd: consumer }];
    for (const moduleType of ["module", "commonjs", "plain"]) {
      const host = path.join(directory, moduleType);
      await mkdir(host);
      if (moduleType !== "plain") {
        await writeFile(path.join(host, "package.json"), JSON.stringify({ type: moduleType, private: true }));
      }
      const executable = path.join(host, path.basename(entry));
      await copyFile(installedCli, executable);
      await assert.rejects(stat(path.join(host, "node_modules")), { code: "ENOENT" });
      executables.push({ executable, cwd: host });
    }
    await assert.rejects(stat(path.join(directory, "node_modules")), { code: "ENOENT" });
    for (const target of executables) {
      const version = await runCli({ ...target, args: ["--version"] });
      assert.equal(version.code, 0, version.stderr);
      assert.equal(version.stdout.trim(), cli.manifest.version);
      assert.equal(version.stderr, "");
      const help = await runCli({ ...target, args: ["--config", invalidConfig, "--help"] });
      assert.equal(help.code, 0, help.stderr);
      assert.ok(help.stdout.includes(cliConfig.command));
      assert.ok(help.stdout.includes(cliConfig.product));
      assert.ok(help.stdout.includes(cliConfig.envPrefix));
      assert.equal(help.stderr, "");
      const operationHelp = await runCli({ ...target, args: ["--config", invalidConfig, ...operation.command, "--help"] });
      assert.equal(operationHelp.code, 0, operationHelp.stderr);
      assert.ok(operationHelp.stdout.includes(`HTTP: GET ${operation.path}`));
      assert.ok(operationHelp.stdout.includes(operation.id));
      assert.equal(operationHelp.stderr, "");
    }
    assert.equal(requests.length, beforeHelp, "Offline help/version must not perform HTTP requests.");
    for (const [index, target] of [executables[0], executables.at(-1)].entries()) {
      const before = requests.length;
      const result = await runCli({
        ...target,
        args: ["--config", path.join(directory, "profiles.json"), "--format", "json", ...operation.command],
        env: { [`${cliConfig.envPrefix}_ENDPOINT`]: endpoint, ...(index === 1 ? { [`${cliConfig.envPrefix}_TOKEN`]: "unused-anonymous-token" } : {}) },
      });
      assert.equal(result.code, 0, result.stderr);
      assert.equal(result.stderr, "");
      const value = JSON.parse(result.stdout);
      assert.deepEqual(value, payload);
      assert.equal(value.observedAt, payload.observedAt);
      assertRequests({ requests, before, count: 1, operation });
    }
    await assert.rejects(stat(path.join(directory, "credentials.json")), { code: "ENOENT" });
  });

  await t.test("declared rate-limit Problems survive SDK and CLI refusal without replay", async () => {
    rateLimited = true;
    const beforeSdk = requests.length;
    const sdkResult = await run({ args: ["sdk-consumer.mjs", "refusal"], cwd: consumer });
    assert.equal(sdkResult.code, 0, sdkResult.stderr);
    assert.equal(sdkResult.stdout, "");
    assert.equal(sdkResult.stderr, "");
    assertRequests({ requests, before: beforeSdk, count: 2, operation });
    const beforeCli = requests.length;
    const result = await runCli({
      executable: installedCli,
      cwd: consumer,
      args: ["--config", path.join(directory, "profiles.json"), "--format", "json", ...operation.command],
      env: { [`${cliConfig.envPrefix}_ENDPOINT`]: endpoint, [`${cliConfig.envPrefix}_TOKEN`]: "unused-anonymous-token" },
    });
    assert.equal(result.code, 1);
    assert.equal(result.stdout, "");
    assert.deepEqual(JSON.parse(result.stderr), { error: problem });
    assertRequests({ requests, before: beforeCli, count: 1, operation });
  });
});

async function readRelease({ source, expectedName }) {
  const owner = path.join(application.clientsRoot, source);
  const sourceManifest = await readJson(path.join(owner, "package.json"));
  assert.equal(sourceManifest.name, expectedName);
  assert.equal(sourceManifest.version, config.version);
  const directory = path.resolve(owner, sourceManifest.publishConfig.directory);
  const manifest = await readJson(path.join(directory, "package.json"));
  const published = { ...sourceManifest };
  delete published.scripts;
  delete published.publishConfig;
  assert.deepEqual(manifest, published, `Rebuild the selected ${source} before acceptance.`);
  assert.equal(manifest.private, false);
  for (const field of ["dependencies", "optionalDependencies", "peerDependencies"]) {
    assert.deepEqual(manifest[field] ?? {}, {});
  }
  const archives = (await readdir(directory)).filter((filename) => filename.endsWith(".tgz"));
  assert.equal(archives.length, 1, `Pack the selected ${source}: expected one archive in its native release directory.`);
  return { directory, manifest, archive: path.join(directory, archives[0]) };
}

async function assertInstalledRelease({ release, installed }) {
  assert.deepEqual(await readJson(path.join(installed, "package.json")), release.manifest);
  const built = (await releaseFiles(release.directory)).filter((filename) => !filename.endsWith(".tgz"));
  const expected = new Map(built.map((filename) => [filename, path.join(release.directory, filename)]));
  // Include inherited workspace licenses in the packer's exact path-to-source map.
  if (release.directory !== application.repoRoot && !built.some((filename) => /LICEN[CS]E(?:\..+)?/i.test(filename))) {
    for await (const entry of glob("LICEN{S,C}E{,.*}", { cwd: application.repoRoot, withFileTypes: true })) {
      if (entry.isDirectory()) {
        continue;
      }
      assert.ok(entry.isFile(), `Inherited license must be a source file, not a workspace link: ${entry.name}`);
      expected.set(entry.name, path.join(application.repoRoot, entry.name));
    }
  }
  assert.deepEqual(await releaseFiles(installed), [...expected.keys()].sort());
  for (const [filename, source] of expected) {
    if (filename === "package.json") {
      continue;
    }
    const [actual, authoritative] = await Promise.all([readFile(path.join(installed, filename)), readFile(source)]);
    assert.deepEqual(actual, authoritative, `Archive content differs from its authoritative source: ${filename}`);
  }
}

async function releaseFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      files.push(...(await releaseFiles(path.join(directory, entry.name))).map((filename) => path.join(entry.name, filename)));
    } else {
      assert.ok(entry.isFile(), `Release artifacts must be files, not workspace links: ${entry.name}`);
      files.push(entry.name);
    }
  }
  return files.sort();
}

function assertRequests({ requests, before, count, operation }) {
  assert.deepEqual(requests.slice(before), Array.from({ length: count }, () => ({ method: operation.method.toUpperCase(), path: operation.path, authorization: undefined, body: "" })));
}

function sdkConsumerSource({ sdk, operation }) {
  return `import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as sdk from ${JSON.stringify(sdk.manifest.name)};
const { endpoint, payload, problem } = JSON.parse(await readFile(new URL("./wire.json", import.meta.url), "utf8"));
assert.equal(fileURLToPath(import.meta.resolve(${JSON.stringify(sdk.manifest.name)})), path.resolve(process.cwd(), "node_modules", ${JSON.stringify(sdk.manifest.name)}, ${JSON.stringify(sdk.manifest.exports["."].import)}));
for (const key of ["XSAAS_APP", "XSAAS_APP_ROOT", "XSAAS_WORKSPACE_ROOT"]) {
  assert.equal(process.env[key], undefined);
}
await assert.rejects(import("@xsaas/app/package.json"), { code: "ERR_MODULE_NOT_FOUND" });
let tokenCalls = 0;
const token = () => {
  tokenCalls += 1;
  return "unused-anonymous-token";
};
const mode = process.argv[2];
assert.ok(["success", "refusal"].includes(mode));
if (mode === "success") {
  for (const credential of [undefined, token]) {
    const client = sdk.createApiClient({ baseUrl: endpoint, token: credential });
    const result = await sdk.${operation.id}({ client, throwOnError: true });
    assert.deepEqual(result.data, payload);
    assert.equal(typeof result.data.observedAt, "string");
    assert.equal(result.data.observedAt, payload.observedAt);
    assert.equal(result.response.status, 200);
  }
} else {
  const client = sdk.createApiClient({ baseUrl: endpoint, token });
  await assert.rejects(sdk.${operation.id}({ client, throwOnError: true }), (error) => {
    assert.ok(sdk.isApiProblemError(error));
    assert.equal(error.status, problem.status);
    assert.deepEqual(error.problem, problem);
    assert.equal(error.response.headers.get("retry-after"), String(problem.retryAfter));
    return true;
  });
  const returned = await sdk.${operation.id}({ client });
  assert.equal(returned.data, undefined);
  assert.deepEqual(returned.error, problem);
  assert.equal(returned.response.status, problem.status);
}
assert.equal(tokenCalls, 0, "Anonymous operations must not resolve configured credentials.");
`;
}

async function runCli({ executable, args, cwd, env }) {
  if (process.platform === "win32") {
    return run({ args: [executable, ...args], cwd, env });
  }
  await access(executable, constants.X_OK);
  return run({ command: executable, args, cwd, env });
}

function run({ command = process.execPath, args, cwd, env = {} }) {
  return new Promise((resolve, reject) => {
    const environment = { ...detachedEnvironment({ context: application, credentialPrefixes: [config.envPrefix] }), ...env };
    execFile(command, args, { cwd, env: environment, encoding: "utf8", timeout: CHILD_TIMEOUT_MS, killSignal: "SIGKILL", maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error && typeof error.code !== "number") {
        reject(error);
        return;
      }
      resolve({ code: error?.code ?? 0, stdout, stderr });
    });
  });
}

async function readJson(filename) {
  return JSON.parse(await readFile(filename, "utf8"));
}
