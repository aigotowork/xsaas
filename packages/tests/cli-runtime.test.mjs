import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { resolveContext } from "../cli-runtime/config.mjs";
import { runCli } from "../cli-runtime/index.mjs";

void test("context keeps profile, environment and explicit flag precedence including false and empty values", async (t) => {
  const { config, options, sdkRuntime, setEnv } = await fixture(t);
  const profile = { endpoint: "https://profile.example", team: "profile-team", clientId: "profile-client", format: "text", timeoutSeconds: 4, browser: false };
  await writeFile(options.config, JSON.stringify({ version: 1, currentProfile: "selected", profiles: { selected: profile } }));
  const selected = await resolveContext({ config, options, sdkRuntime });
  assert.equal(selected.profileName, "selected");
  assert.equal(selected.endpoint, profile.endpoint);
  assert.equal(selected.team, profile.team);
  assert.equal(selected.clientId, profile.clientId);
  assert.equal(selected.timeoutMs, 4000);
  assert.equal(selected.browser, false);
  assert.equal(selected.credentialsFilename, path.join(path.dirname(options.config), "credentials.json"));

  setEnv({ ENDPOINT: "https://env.example", TEAM: "env-team", CLIENT_ID: "env-client", FORMAT: "json", TIMEOUT_SECONDS: "5", BROWSER: "true", TOKEN: "fixture-token" });
  const environment = await resolveContext({ config, options, sdkRuntime });
  assert.equal(environment.endpoint, "https://env.example");
  assert.equal(environment.team, "env-team");
  assert.equal(environment.clientId, "env-client");
  assert.equal(environment.format, "json");
  assert.equal(environment.timeoutMs, 5000);
  assert.equal(environment.browser, true);
  assert.equal(environment.environmentToken, "fixture-token");
  const explicit = await resolveContext({ config, options: { ...options, endpoint: "https://flag.example", team: "", clientId: "", format: "text", timeoutSeconds: "6", browser: false }, sdkRuntime });
  assert.equal(explicit.endpoint, "https://flag.example");
  assert.equal(explicit.team, "");
  assert.equal(explicit.clientId, "");
  assert.equal(explicit.format, "text");
  assert.equal(explicit.timeoutMs, 6000);
  assert.equal(explicit.browser, false);
});

void test("context preserves config/profile/endpoint/settings rejection order and optional endpoints", async (t) => {
  const { config, options, sdkRuntime } = await fixture(t);
  const invalid = { ...options, profile: "bad profile", endpoint: "bad endpoint", format: "invalid" };
  await writeFile(options.config, JSON.stringify({ version: 2, profiles: {} }));
  await assert.rejects(resolveContext({ config, options: invalid, sdkRuntime }), { message: "Invalid profile config file.", code: "CLI_INPUT_ERROR", exitCode: 2 });
  await writeFile(options.config, JSON.stringify({ version: 1, profiles: {} }));
  await assert.rejects(resolveContext({ config, options: invalid, sdkRuntime }), { message: "Profile must contain 1–80 letters, numbers, underscores or dashes." });
  await assert.rejects(resolveContext({ config, options: { ...invalid, profile: "valid" }, sdkRuntime }), { message: "Invalid URL", code: "CLI_INPUT_ERROR", exitCode: 2 });
  await assert.rejects(resolveContext({ config, options: { ...options, endpoint: "", format: "invalid" }, sdkRuntime }), { message: "Set --endpoint, the endpoint environment variable, or a profile endpoint." });
  const context = await resolveContext({ config, options: { ...options, endpoint: "" }, sdkRuntime, requireEndpoint: false });
  assert.equal(context.endpoint, null);
  assert.equal(context.profileName, "default");
  assert.equal(context.format, "json");
  assert.equal(context.timeoutMs, 30000);
});

void test("native CLI help is offline and operation input precedes credential loading", async (t) => {
  const { config, options, sdkRuntime } = await fixture(t);
  const invoked = [];
  const operation = { id: "readItem", command: ["items", "read"], summary: "Read item", description: "Fixture operation", method: "get", path: "/items/{id}", fields: [{ name: "id", location: "path", flag: "id", required: true, schema: { type: "string" } }], security: [{ bearerAuth: [] }], invoke: async (input) => {
    invoked.push(input);
    return { data: input.path };
  } };
  await writeFile(options.config, "invalid JSON");
  const run = captureCli({ t, config, operations: [operation], sdkRuntime });
  const help = await run(["--config", options.config, "items", "--help"]);
  assert.equal(help.exitCode, 0);
  assert.match(help.stdout, /read/);
  assert.equal(help.stderr, "");
  await rm(options.config);
  const missing = await run(["--config", options.config, "items", "read"]);
  assert.equal(missing.exitCode, 2);
  assert.equal(JSON.parse(missing.stderr).error.detail, "Missing id; use --id or --input-file.");
  const protectedResult = await run(["--config", options.config, "items", "read", "--id", "one"]);
  assert.equal(protectedResult.exitCode, 3);
  assert.equal(JSON.parse(protectedResult.stderr).error.code, "CLI_AUTH_ERROR");
  assert.equal(invoked.length, 0);
  operation.security = [{ bearerAuth: [] }, {}];
  const anonymous = await run(["--config", options.config, "items", "read", "--id", "a/b"]);
  assert.equal(anonymous.exitCode, 0);
  assert.deepEqual(JSON.parse(anonymous.stdout), { id: "a/b" });
  assert.equal(invoked[0].client.token, undefined);
  assert.equal(invoked[0].throwOnError, true);
  const invalid = await run(["--unknown"]);
  assert.equal(invalid.exitCode, 2);
  assert.equal(JSON.parse(invalid.stderr).error.code, "commander.unknownOption");
});

void test("native CLI profiles retain persistence, selection and offline auth status", async (t) => {
  const { config, options, sdkRuntime, setEnv } = await fixture(t);
  const run = captureCli({ t, config, operations: [], sdkRuntime });
  const selected = await run(["--config", options.config, "profiles", "set", "local", "--endpoint", "https://local.example", "--browser", "false", "--team", "team-fixture"]);
  assert.equal(selected.exitCode, 0);
  assert.deepEqual(JSON.parse(selected.stdout).settings, { endpoint: "https://local.example", browser: false, team: "team-fixture" });
  assert.equal((await run(["--config", options.config, "profiles", "use", "local"])).exitCode, 0);
  const stored = JSON.parse(await readFile(options.config, "utf8"));
  assert.equal(stored.currentProfile, "local");
  setEnv({ TOKEN: "fixture-token" });
  const status = await run(["--config", options.config, "auth", "status", "--offline"]);
  assert.equal(status.exitCode, 0);
  assert.equal(JSON.parse(status.stdout).kind, "bearer");
  const removed = await run(["--config", options.config, "profiles", "remove", "local"]);
  assert.equal(removed.exitCode, 0);
  const listed = await run(["--config", options.config, "profiles", "list"]);
  assert.deepEqual(JSON.parse(listed.stdout), { currentProfile: "default", profiles: {} });
});

async function fixture(t) {
  const directory = await mkdtemp(path.join(tmpdir(), "cli-runtime-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const config = { product: "Fixture", command: "fixture-cli", version: "1.0.0", envPrefix: `CLIENT_TEST_${randomUUID().replaceAll("-", "_")}`, configDirectory: "fixture", endpoint: "https://product.example", oauth: { clientId: "product-client" } };
  function setEnv(values) {
    for (const [key, value] of Object.entries(values)) {
      const name = `${config.envPrefix}_${key}`;
      process.env[name] = value;
      t.after(() => {
        delete process.env[name];
      });
    }
  }
  return { config, options: { config: path.join(directory, "config.json") }, sdkRuntime: { normalizeEndpoint: (value) => new URL(value).origin, createApiClient: (options) => options }, setEnv };
}

function captureCli({ t, config, operations, sdkRuntime }) {
  const stdout = [];
  const stderr = [];
  const previousExitCode = process.exitCode;
  t.after(() => {
    process.exitCode = previousExitCode;
  });
  t.mock.method(process.stdout, "write", (value) => {
    stdout.push(String(value));
    return true;
  });
  t.mock.method(process.stderr, "write", (value) => {
    stderr.push(String(value));
    return true;
  });
  return async (args) => {
    stdout.length = 0;
    stderr.length = 0;
    process.exitCode = undefined;
    await runCli({ config, operations, sdkRuntime, argv: [process.execPath, config.command, ...args] });
    return { stdout: stdout.join(""), stderr: stderr.join(""), exitCode: process.exitCode ?? 0 };
  };
}
