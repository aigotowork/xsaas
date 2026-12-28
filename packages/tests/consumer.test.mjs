import test from "node:test";
import { resolveApplicationContext } from "../tooling/src/application/context.mjs";
import { applicationEnvironment } from "../tooling/src/application/launcher.mjs";
import { detachedEnvironment } from "./consumer-environment.mjs";

const application = resolveApplicationContext();
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, readdir, writeFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const [config, cliManifest, adminCliManifest, sdkManifest, adminSdkManifest] = await Promise.all([
  "@xsaas/app/clients/cli/src/config.json", "@xsaas/app/clients/cli/package.json", "@xsaas/app/clients/admin-cli/package.json", "@xsaas/app/clients/sdk/package.json", "@xsaas/app/clients/admin-sdk/package.json",
].map(async (filename) => JSON.parse(await readFile(new URL(import.meta.resolve(filename))))));
const CLI_DIRECTORY = path.resolve(application.clientsRoot, "cli", cliManifest.publishConfig.directory);
const ADMIN_CLI_DIRECTORY = path.resolve(application.clientsRoot, "admin-cli", adminCliManifest.publishConfig.directory);
const SDK_DIRECTORY = path.resolve(application.clientsRoot, "sdk", sdkManifest.publishConfig.directory);
const ADMIN_SDK_DIRECTORY = path.resolve(application.clientsRoot, "admin-sdk", adminSdkManifest.publishConfig.directory);
const { createApiClient, getCredential, getTeam, searchPublicDocs, submitPublicFeedback, updateTeam, isApiProblemError } = await import(pathToFileURL(path.join(SDK_DIRECTORY, sdkManifest.main)));
const requests = [];
let tokenCalls = 0;
let revocations = 0;
let pendingAuthorization;
const server = createServer(async (request, response) => {
  const url = new URL(request.url, origin);
  let body = "";
  for await (const chunk of request) {
    body += chunk;
  }
  requests.push({ method: request.method, path: url.pathname, query: [...url.searchParams], authorization: request.headers.authorization, idempotencyKey: request.headers["idempotency-key"], body });
  const send = (status, value, mediaType = "application/json") => response.writeHead(status, { "Content-Type": mediaType }).end(JSON.stringify(value));
  if (url.pathname === "/.well-known/oauth-authorization-server") {
    send(200, { issuer: origin, authorization_endpoint: `${origin}/authorize`, token_endpoint: `${origin}/token`, registration_endpoint: `${origin}/register`, revocation_endpoint: `${origin}/token`, code_challenge_methods_supported: ["S256"] });
  } else if (url.pathname === "/register") {
    const registration = JSON.parse(body);
    assert.equal(registration.token_endpoint_auth_method, "none");
    assert.ok(registration.redirect_uris[0].startsWith("http://127.0.0.1:"));
    send(201, { client_id: "fixture-public-client" });
  } else if (url.pathname === "/token") {
    const form = new URLSearchParams(body);
    if (form.has("token")) {
      revocations += 1;
      response.writeHead(200).end();
      return;
    }
    tokenCalls += 1;
    if (form.get("grant_type") === "authorization_code") {
      assert.equal(form.get("code"), "fixture-code");
      assert.equal(createHash("sha256").update(form.get("code_verifier")).digest("base64url"), pendingAuthorization.searchParams.get("code_challenge"));
      assert.equal(form.get("redirect_uri"), pendingAuthorization.searchParams.get("redirect_uri"));
    } else {
      assert.equal(form.get("grant_type"), "refresh_token");
      assert.ok(form.get("refresh_token").startsWith("refresh-"));
    }
    send(200, { token_type: "Bearer", access_token: `access-${tokenCalls}`, refresh_token: `refresh-${tokenCalls}`, expires_in: 60, scope: "teams:read teams:write" });
  } else if (url.pathname.endsWith("/credential")) {
    send(200, { kind: "api_key", audience: "personal", scopes: ["teams:read"], team: null });
  } else if (url.pathname.endsWith("/redirect")) {
    response.writeHead(302, { Location: `${origin}/redirect-target` }).end();
  } else if (url.pathname.includes("problem")) {
    send(403, { type: "urn:fixture:forbidden", title: "Forbidden", status: 403, code: "FORBIDDEN", detail: "Fixture scope denied.", required_scope: "teams:read", errors: [{ pointer: "/teamId", code: "invalid" }] }, "application/problem+json");
  } else {
    send(200, { id: decodeURIComponent(url.pathname.split("/").at(-1)), name: body ? JSON.parse(body).name : "Fixture", query: Object.fromEntries(url.searchParams) });
  }
});
await new Promise((resolve) => { server.listen(0, "127.0.0.1", resolve); });
const origin = `http://127.0.0.1:${server.address().port}`;
const directory = await mkdtemp(path.join(tmpdir(), "consumer-tests-"));
const configPath = path.join(directory, "config.json");
const CLI = path.join(directory, "cli");
const ADMIN_CLI = path.join(directory, "admin-cli");
await Promise.all([
  copyFile(path.join(CLI_DIRECTORY, Object.values(cliManifest.bin)[0]), CLI),
  copyFile(path.join(ADMIN_CLI_DIRECTORY, Object.values(adminCliManifest.bin)[0]), ADMIN_CLI),
]);

test.after(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => { server.close(resolve); });
  await rm(directory, { recursive: true, force: true });
});

void test("standalone fetch SDK makes HTTP calls, encodes paths and retains typed problem details", async () => {
  const client = createApiClient({ baseUrl: origin, token: () => "sdk-api-key" });
  const result = await getTeam({ client, path: { teamId: "a/b ?%" }, throwOnError: true });
  assert.equal(result.data.id, "a/b ?%");
  assert.equal(requests.at(-1).authorization, "Bearer sdk-api-key");
  const updated = await updateTeam({ client, path: { teamId: "team" }, body: { name: "updated" }, throwOnError: true });
  assert.equal(updated.data.name, "updated");
  await assert.rejects(getTeam({ client, path: { teamId: "problem" }, throwOnError: true }), (error) => isApiProblemError(error) && error.status === 403 && error.problem.code === "FORBIDDEN" && error.problem.required_scope === "teams:read");
  const returned = await getTeam({ client, path: { teamId: "problem" } });
  assert.equal(returned.error.code, "FORBIDDEN");
  await assert.rejects(getCredential({ client, baseUrl: "https://different.example", throwOnError: true }), /different endpoint/);
  const beforeRedirect = requests.length;
  await assert.rejects(getTeam({ client, path: { teamId: "redirect" }, throwOnError: true }), /redirects are not supported/);
  assert.equal(requests.length, beforeRedirect + 1);
});

void test("SDK credential selection follows each generated operation's security contract", async () => {
  let credentialReads = 0;
  const client = createApiClient({ baseUrl: origin, token: () => {
    credentialReads += 1;
    return "configured-key";
  } });
  await searchPublicDocs({ client, query: { q: "billing" }, throwOnError: true });
  assert.equal(requests.at(-1).authorization, undefined);
  const submissionKey = crypto.randomUUID();
  await submitPublicFeedback({ client, headers: { "idempotency-key": submissionKey }, body: { message: "A public submission" }, throwOnError: true });
  assert.equal(requests.at(-1).authorization, undefined);
  assert.equal(requests.at(-1).idempotencyKey, submissionKey);
  assert.equal(credentialReads, 0);
  await getCredential({ client, throwOnError: true });
  assert.equal(requests.at(-1).authorization, "Bearer configured-key");
  assert.ok(credentialReads > 0);
});

void test("extensionless CLIs execute directly in ESM, CommonJS and plain directories", async () => {
  await assert.rejects(stat(path.join(directory, "node_modules")), { code: "ENOENT" });
  const before = requests.length;
  for (const [releaseDirectory, executable, manifest] of [[CLI_DIRECTORY, CLI, cliManifest], [ADMIN_CLI_DIRECTORY, ADMIN_CLI, adminCliManifest]]) {
    const filename = path.basename(Object.values(manifest.bin)[0]);
    assert.equal(path.extname(filename), "");
    assert.deepEqual(manifest.dependencies ?? {}, {});
    assert.deepEqual((await readdir(releaseDirectory)).filter((name) => !name.endsWith(".tgz")).sort(), [...manifest.files, "package.json"].sort());
    for (const moduleType of ["module", "commonjs", "plain"]) {
      const host = await mkdtemp(path.join(directory, `${moduleType}-`));
      if (moduleType !== "plain") {
        await writeFile(path.join(host, "package.json"), JSON.stringify({ type: moduleType, private: true }));
      }
      const relocated = path.join(host, filename);
      await copyFile(executable, relocated);
      const help = await run({ command: process.execPath, args: [relocated, "--help"], cwd: host });
      assert.equal(help.code, 0, help.stderr);
      assert.ok(help.stdout.includes(Object.keys(manifest.bin)[0]));
      if (process.platform !== "win32") {
        assert.equal((await stat(relocated)).mode & 0o111, 0o111);
        const direct = await run({ command: relocated, args: ["--version"], cwd: host });
        assert.equal(direct.code, 0, direct.stderr);
        assert.equal(direct.stdout.trim(), manifest.version);
      }
    }
  }
  assert.equal(requests.length, before);
});

void test("a surface rebuild cleans its own releases and preserves sibling artifacts", async (t) => {
  for (const [releaseDirectory, sourceManifest] of [[CLI_DIRECTORY, cliManifest], [ADMIN_CLI_DIRECTORY, adminCliManifest], [SDK_DIRECTORY, sdkManifest], [ADMIN_SDK_DIRECTORY, adminSdkManifest]]) {
    const manifest = JSON.parse(await readFile(path.join(releaseDirectory, "package.json")));
    assert.equal(manifest.name, sourceManifest.name);
    assert.equal(manifest.private, sourceManifest.private);
    assert.equal(manifest.publishConfig, undefined);
    assert.equal(manifest.scripts, undefined);
  }
  const sibling = await mkdtemp(path.join(application.outputRoot, "build-preservation-"));
  t.after(async () => {
    await rm(sibling, { recursive: true, force: true });
  });
  const marker = path.join(sibling, "keep.txt");
  await writeFile(marker, "unrelated build output");
  const preserved = [marker, path.join(ADMIN_CLI_DIRECTORY, Object.values(adminCliManifest.bin)[0]), path.join(ADMIN_SDK_DIRECTORY, adminSdkManifest.main)];
  const before = await Promise.all(preserved.map((filename) => readFile(filename)));
  const staleFiles = [path.join(CLI_DIRECTORY, "stale.txt"), path.join(SDK_DIRECTORY, "stale.txt")];
  t.after(async () => {
    for (const filename of staleFiles) {
      await rm(filename, { force: true });
    }
  });
  for (const filename of staleFiles) {
    await writeFile(filename, "stale build output");
  }
  const result = await run({ command: process.execPath, args: [path.join(ROOT, "packages/tooling/src/codegen/build-api-clients.mjs"), "--surface", "public"], context: application });
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(await Promise.all(preserved.map((filename) => readFile(filename))), before);
  for (const filename of staleFiles) {
    await assert.rejects(stat(filename), { code: "ENOENT" });
  }
});

void test("CLI help works with invalid config offline; parse errors are JSON diagnostics", async () => {
  const invalidConfig = path.join(directory, "invalid.json");
  await writeFile(invalidConfig, "not JSON");
  const before = requests.length;
  const result = await cli({ args: ["--config", invalidConfig, "teams", "updateTeam", "--help"] });
  assert.equal(result.code, 0);
  assert.match(result.stdout, /--team-id/);
  assert.equal(requests.length, before);
  const failure = await cli({ args: ["unknownCommand"] });
  assert.equal(failure.code, 2);
  assert.equal(failure.stdout, "");
  assert.ok(JSON.parse(failure.stderr).error.code.startsWith("commander."));
});

void test("CLI profile precedence, JSON files, headless API key, body flags and endpoint isolation", async () => {
  assert.equal((await cli({ args: ["profiles", "set", "work", "--endpoint", origin, "--team", "default-team"] })).code, 0);
  assert.equal((await cli({ args: ["profiles", "use", "work"] })).code, 0);
  const result = await cli({ args: ["teams", "updateTeam", "--name", "CLI name"], token: "headless-key" });
  assert.equal(result.code, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).name, "CLI name");
  assert.equal(requests.at(-1).authorization, "Bearer headless-key");
  assert.equal(requests.at(-1).path, "/api/v1/teams/default-team");
  const requestFile = path.join(directory, "request.json");
  await writeFile(requestFile, JSON.stringify({ path: { teamId: "id/with space" }, body: { name: "file body" } }));
  const fromFile = await cli({ args: ["teams", "updateTeam", "--input-file", requestFile], token: "key" });
  assert.equal(fromFile.code, 0, fromFile.stderr);
  assert.equal(JSON.parse(fromFile.stdout).id, "id/with space");
  const stdin = await cli({ args: ["--token-stdin", "account", "getCredential"], stdin: "stdin-key" });
  assert.equal(stdin.code, 0, stdin.stderr);
  assert.equal(requests.at(-1).authorization, "Bearer stdin-key");
  const conflict = await cli({ args: ["--token-stdin", "teams", "updateTeam", "--body-file", "-"], stdin: "{}" });
  assert.equal(conflict.code, 2);
  assert.match(conflict.stderr, /cannot share stdin/);
  const override = await cli({ args: ["--endpoint", origin, "account", "getCredential"], token: "explicit-key", env: { [`${config.envPrefix}_ENDPOINT`]: "https://unreachable.invalid" } });
  assert.equal(override.code, 0, override.stderr);
  const failure = await cli({ args: ["teams", "getTeam", "--team-id", "problem"], token: "key" });
  assert.equal(failure.code, 3);
  assert.equal(JSON.parse(failure.stderr).error.code, "FORBIDDEN");
  assert.equal(failure.stdout, "");
  await assert.rejects(readFile(path.join(directory, "credentials.json")), { code: "ENOENT" });
});

void test("private CLI handles typed query flags and rejects browser login", async () => {
  const privateConfig = JSON.parse(await readFile(new URL(import.meta.resolve("@xsaas/app/clients/admin-cli/src/config.json"))));
  const result = await run({ command: process.execPath, args: [ADMIN_CLI, "--config", path.join(directory, "private.json"), "--endpoint", origin, "users", "adminListUsers", "--page", "2", "--banned-only", "false", "--email-filter", "a&b@example.com"], env: { [`${privateConfig.envPrefix}_TOKEN`]: "internal-key" } });
  assert.equal(result.code, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).query.page, "2");
  assert.equal(JSON.parse(result.stdout).query.bannedOnly, "false");
  assert.equal(JSON.parse(result.stdout).query.emailFilter, "a&b@example.com");
  assert.equal(requests.at(-1).authorization, "Bearer internal-key");
  const login = await run({ command: process.execPath, args: [ADMIN_CLI, "--config", path.join(directory, "private.json"), "--endpoint", origin, "auth", "login"] });
  assert.equal(login.code, 2);
  assert.match(login.stderr, /use a scoped API key/);
});

void test("browser loopback login validates callback state/issuer and PKCE, refreshes and revokes", async () => {
  const result = await cli({ args: ["--endpoint", origin, "auth", "login", "--no-browser"], onStderr: async (text) => {
    const match = text.match(/http:\/\/127\.0\.0\.1:\d+\/authorize\?[^\s]+/);
    if (!match || pendingAuthorization) {
      return;
    }
    pendingAuthorization = new URL(match[0]);
    assert.equal(pendingAuthorization.searchParams.get("code_challenge_method"), "S256");
    const callback = new URL(pendingAuthorization.searchParams.get("redirect_uri"));
    callback.searchParams.set("state", "wrong-state");
    callback.searchParams.set("code", "fixture-code");
    assert.equal((await fetch(callback)).status, 400);
    callback.searchParams.set("state", pendingAuthorization.searchParams.get("state"));
    callback.searchParams.set("iss", "https://wrong-issuer.invalid");
    assert.equal((await fetch(callback)).status, 400);
    callback.searchParams.set("iss", origin);
    assert.equal((await fetch(callback)).status, 200);
  } });
  assert.equal(result.code, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).kind, "oauth");
  const credentialsFilename = path.join(directory, "credentials.json");
  assert.equal((await stat(credentialsFilename)).mode & 0o777, 0o600);
  const credentials = JSON.parse(await readFile(credentialsFilename, "utf8"));
  const key = Object.keys(credentials.sessions)[0];
  credentials.sessions[key].expiresAt = Date.now() - 100;
  await writeFile(credentialsFilename, JSON.stringify(credentials), { mode: 0o600 });
  const before = tokenCalls;
  const concurrent = await Promise.all([cli({ args: ["account", "getCredential"] }), cli({ args: ["account", "getCredential"] })]);
  for (const refresh of concurrent) {
    assert.equal(refresh.code, 0, refresh.stderr);
  }
  assert.equal(tokenCalls, before + 1, "concurrent calls should reuse the newly rotated token");
  const endpointChange = await cli({ args: ["--endpoint", "http://127.0.0.1:1", "account", "getCredential"] });
  assert.equal(endpointChange.code, 3);
  assert.match(endpointChange.stderr, /No credential/);
  const refreshed = await cli({ args: ["auth", "refresh"] });
  assert.equal(refreshed.code, 0, refreshed.stderr);
  const loggedOut = await cli({ args: ["auth", "logout"] });
  assert.equal(loggedOut.code, 0, loggedOut.stderr);
  assert.equal(JSON.parse(loggedOut.stdout).remote, "revoked");
  assert.equal(revocations, 1);
  assert.equal(Object.keys(JSON.parse(await readFile(credentialsFilename, "utf8")).sessions).length, 0);
  const denied = await cli({ args: ["account", "getCredential"] });
  assert.equal(denied.code, 3);
});

void test("packed SDK installs outside workspace with functioning declarations and fetch runtime", async () => {
  const consumer = path.join(directory, "independent");
  await import("node:fs/promises").then(({ mkdir }) => mkdir(consumer));
  await run({ command: "npm", args: ["pack", "--pack-destination", consumer], cwd: SDK_DIRECTORY });
  const archive = (await import("node:fs/promises").then(({ readdir }) => readdir(consumer))).find((name) => name.endsWith(".tgz"));
  await writeFile(path.join(consumer, "package.json"), JSON.stringify({ type: "module", private: true }));
  await run({ command: "npm", args: ["install", "--offline", "--ignore-scripts", "--no-package-lock", path.join(consumer, archive)], cwd: consumer });
  const manifest = JSON.parse(await readFile(path.join(SDK_DIRECTORY, "package.json")));
  const independentSdk = await import(pathToFileURL(path.join(consumer, "node_modules", manifest.name, manifest.main)));
  const client = independentSdk.createApiClient({ baseUrl: origin, token: "tarball-key" });
  assert.equal((await independentSdk.getCredential({ client, throwOnError: true })).data.kind, "api_key");
  await writeFile(path.join(consumer, "consumer.ts"), `import { createApiClient, getTeam, updateTeam } from ${JSON.stringify(manifest.name)};\nconst client = createApiClient({baseUrl: ${JSON.stringify(origin)}});\nawait getTeam({client, path: {teamId: "id"}});\nawait updateTeam({client, path:{teamId:"id"}, body:{name:"name"}});\n// @ts-expect-error request body is required\nawait updateTeam({client,path:{teamId:"id"}});\n// @ts-expect-error teamId must be a string\nawait getTeam({client,path:{teamId:42}});\n`);
  const require = createRequire(path.join(ROOT, "packages/tooling/src/codegen/api-clients/package.json"));
  const tsc = path.join(path.dirname(require.resolve("typescript/package.json")), "bin/tsc");
  await run({ command: process.execPath, args: [tsc, "--noEmit", "--strict", "--module", "NodeNext", "--target", "ES2022", "--skipLibCheck", "consumer.ts"], cwd: consumer });
});

void test("packed CLIs install offline without dependency tarballs and with an empty npm cache", async () => {
  const fixtures = await mkdtemp(path.join(directory, "cli-tarballs-"));
  const npmCache = await mkdtemp(path.join(directory, "empty-npm-cache-"));
  assert.deepEqual(await readdir(npmCache), []);
  const npmEnvironment = { npm_config_cache: npmCache };
  for (const [packageName, releaseDirectory] of [["cli", CLI_DIRECTORY], ["admin-cli", ADMIN_CLI_DIRECTORY]]) {
    const manifest = JSON.parse(await readFile(path.join(releaseDirectory, "package.json")));
    const consumer = path.join(directory, `${packageName}-independent`);
    await mkdir(consumer);
    const cliPack = await run({ command: "npm", args: ["pack", "--offline", "--ignore-scripts", "--json", "--pack-destination", fixtures], cwd: releaseDirectory, env: npmEnvironment });
    const cliArchive = path.join(fixtures, JSON.parse(cliPack.stdout)[0].filename);
    await writeFile(path.join(consumer, "package.json"), JSON.stringify({ type: "module", private: true }));
    await run({ command: "npm", args: ["install", "--offline", "--ignore-scripts", "--no-package-lock", cliArchive], cwd: consumer, env: npmEnvironment });
    const installed = JSON.parse(await readFile(path.join(consumer, "node_modules/.package-lock.json")));
    assert.deepEqual(Object.keys(installed.packages), [`node_modules/${manifest.name}`]);
    const executable = path.join(consumer, "node_modules", manifest.name, Object.values(manifest.bin)[0]);
    const help = await run({ command: process.execPath, args: [executable, "--help"], cwd: consumer });
    assert.equal(help.code, 0, help.stderr);
    if (packageName === "cli") {
      const result = await run({ command: process.execPath, args: [executable, "--config", path.join(consumer, "profile.json"), "--endpoint", origin, "account", "getCredential"], cwd: consumer, env: { [`${config.envPrefix}_TOKEN`]: "packed-cli-key" } });
      assert.equal(result.code, 0, result.stderr);
      assert.equal(JSON.parse(result.stdout).kind, "api_key");
      assert.equal(requests.at(-1).authorization, "Bearer packed-cli-key");
    }
  }
});

async function cli({ args, token, stdin, env = {}, onStderr }) {
  return run({ command: process.execPath, args: [CLI, "--config", configPath, ...args], env: { ...env, ...(token ? { [`${config.envPrefix}_TOKEN`]: token } : {}) }, stdin, onStderr });
}

async function run({ command, args, cwd = ROOT, env = {}, context, stdin, onStderr }) {
  return new Promise((resolve, reject) => {
    const environment = { ...detachedEnvironment({ context: application, credentialPrefixes: [config.envPrefix] }), ...env };
    const child = spawn(command, args, { cwd, env: context ? applicationEnvironment({ context, env: environment }) : environment, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let pending = Promise.resolve();
    const timer = setTimeout(() => { child.kill("SIGKILL"); reject(new Error(`Command timed out: ${command} ${args.join(" ")}`)); }, 20_000);
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
      if (onStderr) {
        pending = pending.then(() => onStderr(stderr)).catch((error) => { child.kill(); reject(error); });
      }
    });
    child.once("error", reject);
    child.once("close", async (code) => {
      clearTimeout(timer);
      await pending;
      if (command === "npm" || command === process.execPath && args[0]?.endsWith("/tsc")) {
        if (code !== 0) {
          reject(new Error(stdout + stderr));
          return;
        }
      }
      resolve({ code, stdout, stderr });
    });
    child.stdin.end(stdin ?? "");
  });
}
