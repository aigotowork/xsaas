import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { access, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deriveOperations } from "@xsaas/tooling/codegen/api-clients/openapi.mjs";
import { cleanupApiKeyCliFixture, prepareApiKeyCliFixture } from "./api-key-cli.fixture.mjs";

const manifest = JSON.parse(await readFile(new URL(import.meta.resolve("@xsaas/app/clients/cli/package.json")), "utf8"));
const releaseDirectory = new URL(`${manifest.publishConfig.directory}/`, new URL("./", import.meta.resolve("@xsaas/app/clients/cli/package.json")));
const CLI = fileURLToPath(new URL(Object.values(manifest.bin)[0], releaseDirectory));
const REQUEST_TIMEOUT_SECONDS = 30;
const CHILD_TIMEOUT_MS = (REQUEST_TIMEOUT_SECONDS + 5) * 1000;
const config = JSON.parse(await readFile(new URL(import.meta.resolve("@xsaas/app/clients/cli/src/config.json")), "utf8"));
const document = JSON.parse(await readFile(new URL(import.meta.resolve("@xsaas/app/clients/sdk/openapi.json")), "utf8"));
const operations = deriveOperations(document);

void test("AK-T01 native CLI consumes a real local Worker/D1 with explicit scope and team isolation", async (t) => {
  assert.ok(process.env.API_KEY_CLI_BASE_URL, "Set API_KEY_CLI_BASE_URL to the controller's isolated preview.");
  assert.ok(process.env.API_KEY_CLI_FIXTURE, "Set API_KEY_CLI_FIXTURE to a new temporary file outside the checkout.");
  await access(CLI);
  const fixturePath = resolve(process.env.API_KEY_CLI_FIXTURE);
  const directory = await mkdtemp(join(tmpdir(), "api-key-cli-"));
  t.after(async () => {
    await rm(directory, { recursive: true, force: true });
  });
  const { fixture, queryLocalD1, sqlStringLiteral: q, enabled } = await prepareApiKeyCliFixture({
    endpoint: process.env.API_KEY_CLI_BASE_URL, fixturePath,
  });
  t.after(async () => {
    await cleanupApiKeyCliFixture({ fixturePath });
    t.diagnostic("cleanup: api_key=0 membership=0 team=0 user=0; fixture removed");
  });

  async function cli({ id, token = fixture.teamToken, fields = {} }) {
    const operation = operations.find((entry) => entry.id === id);
    assert.ok(operation, `Missing generated operation ${id}`);
    const args = [CLI, "--endpoint", fixture.endpoint, "--config", join(directory, "config.json"),
      "--profile", "default", "--format", "json", "--timeout-seconds", String(REQUEST_TIMEOUT_SECONDS), ...operation.command];
    for (const [name, value] of Object.entries(fields)) {
      const field = operation.fields.find((entry) => entry.name === name);
      assert.ok(field, `Missing generated flag ${id}.${name}`);
      args.push(`--${field.flag}`, value);
    }
    const environment = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith(`${config.envPrefix}_`)));
    environment[`${config.envPrefix}_TOKEN`] = token;
    const result = await new Promise((resolveResult, reject) => {
      execFile(process.execPath, args, { env: environment, timeout: CHILD_TIMEOUT_MS, killSignal: "SIGKILL", encoding: "utf8" }, (error, stdout, stderr) => {
        if (error && typeof error.code !== "number") {
          reject(new Error(`CLI ${id} failed to start or exceeded its deadline.`));
          return;
        }
        resolveResult({ code: error?.code ?? 0, stdout, stderr });
      });
    });
    for (const secret of [fixture.accountToken, fixture.teamToken]) {
      result.stdout = result.stdout.replaceAll(secret, "[redacted]");
      result.stderr = result.stderr.replaceAll(secret, "[redacted]");
    }
    return result;
  }

  function success(result) {
    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stderr, "");
    return JSON.parse(result.stdout);
  }

  function forbidden(result) {
    assert.equal(result.code, 3);
    assert.equal(result.stdout, "");
    const problem = JSON.parse(result.stderr).error;
    assert.equal(problem.status, 403);
    assert.equal(problem.code, "FORBIDDEN");
  }

  function businessRows() {
    return queryLocalD1({ sql: `SELECT * FROM team WHERE id IN (${q(fixture.teamId)},${q(fixture.otherTeamId)}) ORDER BY id;` });
  }
  const before = await businessRows();
  const memberships = await queryLocalD1({ sql: `SELECT count(*) FROM team_membership WHERE userId=${q(fixture.userId)} AND isActive=1;` });
  assert.equal(memberships, "2");
  if (!enabled) {
    await t.test("CLI-FEATURE-OFF: disabled API Key admission refuses the real CLI without changing teams", async () => {
      for (const token of [fixture.accountToken, fixture.teamToken]) {
        const result = await cli({ id: "getCredential", token });
        assert.equal(result.code, 3);
        assert.equal(result.stdout, "");
        assert.equal(JSON.parse(result.stderr).error.status, 401);
      }
      assert.equal(await businessRows(), before);
    });
    await t.test("CLI-READ", { skip: "API Keys are disabled in this preview." }, () => {});
    await t.test("CLI-SCOPE", { skip: "API Keys are disabled in this preview." }, () => {});
    await t.test("CLI-AUDIENCE", { skip: "API Keys are disabled in this preview." }, () => {});
    return;
  }
  const accountCredential = success(await cli({ id: "getCredential", token: fixture.accountToken }));
  assert.deepEqual(accountCredential, { kind: "api-key", audience: "personal", team: null, scopes: ["teams:read"] });
  assert.equal(success(await cli({ id: "getTeam", token: fixture.accountToken, fields: { teamId: fixture.otherTeamId } })).id, fixture.otherTeamId);

  await t.test("CLI-READ: command flags reach the generated client and only team A is returned", async () => {
    const credential = success(await cli({ id: "getCredential" }));
    assert.deepEqual(credential, { kind: "api-key", audience: "team", team: { id: fixture.teamId }, scopes: ["teams:read"] });
    const teams = success(await cli({ id: "listTeams" }));
    assert.deepEqual(teams.map(({ id }) => id), [fixture.teamId]);
    assert.equal(success(await cli({ id: "getTeam", fields: { teamId: fixture.teamId } })).id, fixture.teamId);
  });

  await t.test("CLI-SCOPE: read does not permit a write or another resource; complete team rows stay unchanged", async () => {
    forbidden(await cli({ id: "updateTeam", fields: { teamId: fixture.teamId, name: "CLI forbidden rename" } }));
    forbidden(await cli({ id: "listTeamMembers", fields: { teamId: fixture.teamId } }));
    assert.equal(await businessRows(), before);
  });

  await t.test("CLI-AUDIENCE: a valid team B membership does not widen the team A credential", async () => {
    forbidden(await cli({ id: "getTeam", fields: { teamId: fixture.otherTeamId } }));
    assert.equal(success(await cli({ id: "getTeam", fields: { teamId: fixture.teamId } })).id, fixture.teamId);
    assert.equal(await businessRows(), before);
  });
});
