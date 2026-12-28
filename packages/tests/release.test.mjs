import test from "node:test";
import { resolveApplicationContext } from "../tooling/src/application/context.mjs";
import { applicationEnvironment } from "../tooling/src/application/launcher.mjs";
import { detachedEnvironment } from "./consumer-environment.mjs";

const application = resolveApplicationContext();
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { access, constants, cp, mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { deriveOperations } from "@xsaas/tooling/codegen/api-clients/openapi.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const SOURCES = ["sdk", "cli", "admin-sdk", "admin-cli"];

void test("renamed template preserves releases on failure and delivers offline SDK/CLI archives", { timeout: 110_000 }, async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), "client-release-"));
  t.after(async () => {
    await rm(directory, { recursive: true, force: true });
  });
  const checkout = path.join(directory, "checkout");
  const fixtureApp = path.join(checkout, "apps/release-fixture");
  const fixtureClients = path.join(fixtureApp, "clients");
  const fixtureOutput = path.join(fixtureApp, ".build");
  const codegen = "packages/tooling/src/codegen";
  await mkdir(fixtureClients, { recursive: true });
  await writeFile(path.join(checkout, "package.json"), JSON.stringify({ type: "module", private: true }));
  await writeFile(path.join(fixtureApp, "package.json"), JSON.stringify({ type: "module", private: true, xsaas: { id: "release-fixture" } }));
  const fixtureContext = resolveApplicationContext({ app: "release-fixture", root: checkout });
  await symlink(path.join(ROOT, "node_modules"), path.join(checkout, "node_modules"), "dir");
  for (const source of SOURCES) {
    await cp(path.join(application.clientsRoot, source), path.join(fixtureClients, source), {
      recursive: true, filter: (filename) => !["node_modules", "dist"].includes(path.basename(filename)),
    });
  }
  for (const source of ["packages/tooling/src/codegen", "packages/tooling/src/application", "packages/tooling/src/utils", "packages/cli-runtime"]) {
    await cp(path.join(ROOT, source), path.join(checkout, source), {
      recursive: true, filter: (filename) => !["node_modules", "dist"].includes(path.basename(filename)),
    });
  }
  for (const source of ["packages/tooling", "packages/tooling/src/codegen/api-clients", "packages/cli-runtime"]) {
    await mkdir(path.join(checkout, source), { recursive: true });
    await symlink(path.join(ROOT, source, "node_modules"), path.join(checkout, source, "node_modules"), "dir");
  }
  const originalConfig = JSON.parse(await readFile(path.join(application.clientsRoot, "client.config.json"), "utf8"));
  const config = {
    ...originalConfig,
    product: "release-fixture",
    version: "2.3.4",
    sdkPackage: "@release-fixture/client",
    cliPackage: "@release-fixture/terminal",
    command: "fixture-terminal",
    envPrefix: "RELEASE_FIXTURE",
    configDirectory: "release-fixture",
    endpoint: "https://fixture.invalid",
    admin: {
      sdkPackage: "@release-fixture/staff-client",
      cliPackage: "@release-fixture/staff-terminal",
      command: "fixture-staff",
      envPrefix: "RELEASE_FIXTURE_STAFF",
      configDirectory: "release-fixture-staff",
    },
  };
  const documents = {
    public: JSON.parse(await readFile(path.join(application.clientsRoot, "sdk/openapi.json"), "utf8")),
    admin: JSON.parse(await readFile(path.join(application.clientsRoot, "admin-sdk/openapi.json"), "utf8")),
  };
  await writeFile(path.join(fixtureClients, "client.config.json"), JSON.stringify(config));
  const envelope = path.join(directory, "envelope.json");
  await writeFile(envelope, JSON.stringify(documents));
  await run({ command: process.execPath, args: [`${codegen}/generate-api-clients.mjs`, "--input", envelope], cwd: checkout, context: fixtureContext });
  await run({ command: process.execPath, args: [`${codegen}/generate-api-clients.mjs`, "--input", envelope, "--check"], cwd: checkout, context: fixtureContext });
  const build = () => run({ command: process.execPath, args: [`${codegen}/build-api-clients.mjs`], cwd: checkout, context: fixtureContext });
  await build();
  const releases = [];
  for (const source of SOURCES.slice(0, 4)) {
    const owner = path.join(fixtureClients, source);
    const manifest = JSON.parse(await readFile(path.join(owner, "package.json"), "utf8"));
    const release = path.resolve(owner, manifest.publishConfig.directory);
    const privatePackage = source.startsWith("admin-");
    const brand = privatePackage ? config.admin : config;
    const kind = source.endsWith("cli") ? "cli" : "sdk";
    assert.equal(release, path.join(fixtureOutput, "clients", `${brand.command}-${kind}`));
    assert.equal(manifest.name, kind === "cli" ? brand.cliPackage : brand.sdkPackage);
    assert.equal(manifest.version, config.version);
    assert.equal(manifest.private, privatePackage);
    const entry = kind === "cli" ? Object.values(manifest.bin)[0] : manifest.main;
    if (kind === "cli") {
      const generated = JSON.parse(await readFile(path.join(owner, "src/config.json"), "utf8"));
      assert.equal(generated.product, config.product);
      assert.equal(generated.configDirectory, brand.configDirectory);
      assert.equal(generated.envPrefix, brand.envPrefix);
    }
    releases.push({ source, directory: release, manifest, entry, brand, kind, surface: privatePackage ? "admin" : "public" });
    await writeFile(path.join(release, "previous-release.txt"), source);
  }
  const previous = await Promise.all(releases.map((release) => readFile(path.join(release.directory, release.entry))));
  const sibling = path.join(fixtureOutput, "unrelated-web-output.txt");
  await writeFile(sibling, "keep web output");

  await t.test("late SDK type errors and CLI bundle errors retain every selected release", async () => {
    for (const [source, injection, expected] of [
      ["admin-sdk", "\nconst releaseFailure: string = 42;\n", /not assignable/],
      ["admin-cli", '\nimport "./missing-release-fixture.js";\n', /Could not resolve/],
    ]) {
      const filename = path.join(fixtureClients, source, "src/index.ts");
      const original = await readFile(filename, "utf8");
      try {
        await writeFile(filename, original + injection);
        await assert.rejects(build(), (error) => expected.test(error.stdout + error.stderr));
        await assertPrevious();
      } finally {
        await writeFile(filename, original);
      }
    }
  });

  await t.test("failed promotion restores packages already replaced", async () => {
    const filename = path.join(fixtureClients, "admin-cli/package.json");
    const original = await readFile(filename, "utf8");
    const manifest = JSON.parse(original);
    manifest.publishConfig.directory = "../../.build/clients/blocked-parent/admin-cli";
    const obstruction = path.join(fixtureOutput, "clients/blocked-parent");
    await writeFile(obstruction, "preserve obstruction");
    try {
      await writeFile(filename, JSON.stringify(manifest));
      await assert.rejects(build(), (error) => /EEXIST|ENOTDIR/.test(error.stderr));
      await assertPrevious();
      assert.equal(await readFile(obstruction, "utf8"), "preserve obstruction");
    } finally {
      await writeFile(filename, original);
      await rm(obstruction);
    }
  });

  await build();
  for (const release of releases) {
    await assert.rejects(stat(path.join(release.directory, "previous-release.txt")), { code: "ENOENT" });
  }
  assert.equal(await readFile(sibling, "utf8"), "keep web output");
  const githubOutput = path.join(directory, "github-output.txt");
  await run({ command: process.execPath, args: [`${codegen}/pack-api-clients.mjs`], cwd: checkout, context: fixtureContext, env: { GITHUB_OUTPUT: githubOutput } });
  const outputs = await readFile(githubOutput, "utf8");
  const cache = path.join(directory, "empty-npm-cache");
  const consumer = path.join(directory, "consumer");
  await mkdir(cache);
  await mkdir(consumer);
  assert.deepEqual(await readdir(cache), []);
  const archives = [];
  for (const release of releases) {
    const files = (await readdir(release.directory)).filter((name) => name.endsWith(".tgz"));
    assert.equal(files.length, 1);
    const archive = path.join(release.directory, files[0]);
    archives.push(archive);
    const surfaceOutput = outputs.split(`${release.surface}<<CLIENT_ARCHIVES\n`)[1].split("\nCLIENT_ARCHIVES")[0].split("\n");
    assert.ok(surfaceOutput.includes(path.relative(checkout, archive)));
    assert.equal(surfaceOutput.length, 2);
  }
  await writeFile(path.join(consumer, "package.json"), JSON.stringify({ type: "module", private: true }));
  await run({ command: "npm", args: ["install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund", "--no-package-lock", ...archives], cwd: consumer, env: { npm_config_cache: cache } });
  const installed = JSON.parse(await readFile(path.join(consumer, "node_modules/.package-lock.json"), "utf8"));
  assert.deepEqual(Object.keys(installed.packages).sort(), releases.map((release) => `node_modules/${release.manifest.name}`).sort());

  await t.test("installed packages use the new brand, environment and HTTP bindings", async () => {
    const requests = [];
    const server = createServer((request, response) => {
      requests.push({ path: request.url, authorization: request.headers.authorization });
      response.writeHead(200, { "Content-Type": "application/json" }).end('{"ok":true}');
    });
    t.after(async () => {
      server.closeAllConnections();
      await new Promise((resolve) => {
        server.close(resolve);
      });
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const endpoint = `http://127.0.0.1:${server.address().port}`;
    for (const release of releases) {
      const operation = deriveOperations(documents[release.surface]).find((entry) => entry.method === "get" && !entry.body?.required && !entry.fields.some((field) => field.required) && entry.security.some((requirement) => Object.keys(requirement).length > 0));
      assert.ok(operation, `missing no-input authenticated GET fixture for ${release.surface}`);
      const entry = path.join(consumer, "node_modules", release.manifest.name, release.entry);
      if (release.kind === "sdk") {
        const sdk = await import(pathToFileURL(entry));
        const client = sdk.createApiClient({ baseUrl: endpoint, token: "renamed-token" });
        assert.equal((await sdk[operation.id]({ client, throwOnError: true })).data.ok, true);
        assert.ok((await readdir(path.dirname(entry))).includes("index.d.ts"));
      } else {
        const detached = path.join(directory, path.basename(entry));
        await cp(entry, detached);
        const help = await run({ command: process.execPath, args: [detached, "--help"], cwd: directory });
        assert.ok(help.stdout.includes(release.brand.command));
        assert.ok(help.stdout.includes(release.brand.envPrefix));
        const version = await run({ command: process.platform === "win32" ? process.execPath : detached, args: process.platform === "win32" ? [detached, "--version"] : ["--version"], cwd: directory });
        assert.equal(version.stdout.trim(), config.version);
        const response = await run({ command: process.execPath, args: [detached, "--config", path.join(directory, `${release.source}-profiles.json`), ...operation.command], cwd: directory, env: { [`${release.brand.envPrefix}_ENDPOINT`]: endpoint, [`${release.brand.envPrefix}_TOKEN`]: "renamed-token" } });
        assert.equal(JSON.parse(response.stdout).ok, true);
        if (process.platform !== "win32") {
          await access(entry, constants.X_OK);
          const installedVersion = await run({ command: entry, args: ["--version"], cwd: consumer });
          assert.equal(installedVersion.stdout.trim(), config.version);
        }
      }
      assert.equal(requests.at(-1).path, operation.path);
      assert.equal(requests.at(-1).authorization, "Bearer renamed-token");
    }
    await assert.rejects(stat(path.join(directory, "node_modules")), { code: "ENOENT" });
    const sdkImports = releases.filter((release) => release.kind === "sdk").map((release, index) => `import { createApiClient as create${index} } from ${JSON.stringify(release.manifest.name)};\ncreate${index}({ baseUrl: ${JSON.stringify(endpoint)} });\n// @ts-expect-error endpoint must be a string\ncreate${index}({ baseUrl: 42 });`);
    await writeFile(path.join(consumer, "consumer.ts"), sdkImports.join("\n"));
    const require = createRequire(path.join(ROOT, "packages/tooling/src/codegen/api-clients/package.json"));
    const tsc = path.join(path.dirname(require.resolve("typescript/package.json")), "bin/tsc");
    await run({ command: process.execPath, args: [tsc, "--noEmit", "--strict", "--module", "NodeNext", "--target", "ES2022", "--skipLibCheck", "consumer.ts"], cwd: consumer });
  });

  async function assertPrevious() {
    for (const [index, release] of releases.entries()) {
      assert.deepEqual(await readFile(path.join(release.directory, release.entry)), previous[index]);
      assert.equal(await readFile(path.join(release.directory, "previous-release.txt"), "utf8"), release.source);
    }
    assert.equal(await readFile(sibling, "utf8"), "keep web output");
    assert.deepEqual(await readdir(path.join(fixtureApp, ".cache/api-clients")), []);
  }
});

async function run({ command, args, cwd, env = {}, context }) {
  const environment = { ...detachedEnvironment({ context: application, credentialPrefixes: ["RELEASE_FIXTURE"] }), ...env };
  return promisify(execFile)(command, args, { cwd, env: context ? applicationEnvironment({ context, env: environment }) : environment, timeout: 60_000, maxBuffer: 16 * 1024 * 1024 });
}
