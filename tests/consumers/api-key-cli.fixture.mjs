import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { lstat, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const FIXTURE_EXPIRY_SECONDS = 3600;
await import("../../packages/tooling/src/application/register.mjs");

/** Reuse native key generation in Node without adding an application compatibility module. */
async function loadFixtureModules({ endpoint }) {
  const origin = new URL(endpoint);
  assert.ok(["127.0.0.1", "[::1]", "localhost"].includes(origin.hostname), "A controller-owned loopback preview is required.");
  assert.equal(origin.protocol, "http:");
  assert.equal(origin.href, `${origin.origin}/`);
  process.env.E2E_BASE_URL = origin.origin;

  const [local, keys, roles, userRoles, configuration, selection, wrangler] = await Promise.all([
      import("@xsaas/app/tests/e2e/local-wrangler-state.ts"),
      import("@xsaas/saas-server/modules/api-keys/format.ts"),
      import("@xsaas/saas-server/modules/teams/policy/team-roles.ts"),
      import("@xsaas/saas-server/modules/identity/policy/roles.ts"),
      import("@xsaas/app/config/resolve.ts"),
      import("@xsaas/app/config/features/selector.ts"),
      import("@xsaas/tooling/utils/parse-wrangler.mjs"),
    ]);
    assert.equal(new URL((await import("@xsaas/app/tests/e2e/e2e-environment.mjs")).getE2ERuntimeEnv().E2E_BASE_URL).origin, origin.origin);
    return { ...local, ...keys, ...roles, ...userRoles, ...configuration, ...selection, ...wrangler };
}

export async function prepareApiKeyCliFixture({ endpoint, fixturePath }) {
  const modules = await loadFixtureModules({ endpoint });
  const { queryLocalD1, sqlStringLiteral: q, generateApiKey, SYSTEM_ROLES_ENUM, ROLES_ENUM } = modules;
  const account = await generateApiKey();
  const team = await generateApiKey();
  const suffix = randomUUID();
  const nowMs = Date.now();
  const now = Math.floor(nowMs / 1000);
  const fixture = {
    endpoint: new URL(endpoint).origin,
    userId: `usr_cli_${suffix}`,
    teamId: `team_cli_a_${suffix}`,
    otherTeamId: `team_cli_b_${suffix}`,
    accountKeyId: `akey_cli_account_${suffix}`,
    teamKeyId: `akey_cli_team_${suffix}`,
    accountToken: account.secret,
    teamToken: team.secret,
  };
  await mkdir(dirname(fixturePath), { recursive: true, mode: 0o700 });
  await writeFile(fixturePath, `${JSON.stringify(fixture)}\n`, { mode: 0o600, flag: "wx" });

  try {
    const overrides = JSON.parse(await queryLocalD1({ sql: `SELECT json_group_array(json_object(
      'key',key,'overrideValue',json(CASE overrideValue WHEN 1 THEN 'true' WHEN 0 THEN 'false' ELSE 'null' END),
      'revision',revision,'updatedAt',updatedAt,'updatedByUserId',updatedByUserId))
      FROM feature_override WHERE key='apiKeys';` }));
    const config = modules.resolveConfig({ environment: { FEATURE_API_KEYS_ENABLED:
      process.env.FEATURE_API_KEYS_ENABLED ?? modules.parseWranglerConfig().vars?.FEATURE_API_KEYS_ENABLED,
    } });
    const enabled = modules.selectRuntimeFeatures({ config, overrides }).apiKeys.enabled;
    await queryLocalD1({ sql: `
      INSERT INTO user (id,createdAt,updatedAt,updateCounter,firstName,lastName,email,role,emailVerified,emailVerifiedAt)
        VALUES (${q(fixture.userId)},${now},${now},0,'Alice','CLI',${q(`cli-${suffix}@example.invalid`)},${q(ROLES_ENUM.USER)},1,${nowMs});
      INSERT INTO team (id,createdAt,updatedAt,updateCounter,name,slug,cancelAtPeriodEnd) VALUES
        (${q(fixture.teamId)},${now},${now},0,'CLI workspace A',${q(`cli-a-${suffix}`)},0),
        (${q(fixture.otherTeamId)},${now},${now},0,'CLI workspace B',${q(`cli-b-${suffix}`)},0);
      INSERT INTO team_membership (id,createdAt,updatedAt,updateCounter,teamId,userId,roleId,isSystemRole,joinedAt,isActive) VALUES
        (${q(`tmem_cli_a_${suffix}`)},${now},${now},0,${q(fixture.teamId)},${q(fixture.userId)},${q(SYSTEM_ROLES_ENUM.OWNER)},1,${now},1),
        (${q(`tmem_cli_b_${suffix}`)},${now},${now},0,${q(fixture.otherTeamId)},${q(fixture.userId)},${q(SYSTEM_ROLES_ENUM.OWNER)},1,${now},1);
      INSERT INTO api_key (id,createdAt,updatedAt,updateCounter,userId,teamId,name,keyHash,keyPrefix,last4,scopes,expiresAt) VALUES
        (${q(fixture.accountKeyId)},${now},${now},0,${q(fixture.userId)},NULL,'CLI account read',${q(account.hash)},${q(account.prefix)},${q(account.last4)},'["teams:read"]',${now + FIXTURE_EXPIRY_SECONDS}),
        (${q(fixture.teamKeyId)},${now},${now},0,${q(fixture.userId)},${q(fixture.teamId)},'CLI team read',${q(team.hash)},${q(team.prefix)},${q(team.last4)},'["teams:read"]',${now + FIXTURE_EXPIRY_SECONDS});
    ` });
    return { fixture, queryLocalD1, sqlStringLiteral: q, enabled };
  } catch (cause) {
    let detail = cause instanceof Error ? cause.message.split("\n")[0] : "Unknown preparation error";
    for (const value of [account.secret, team.secret, account.hash, team.hash]) {
      detail = detail.replaceAll(value, "[redacted]");
    }
    // The original cause may contain tokens or SQL key hashes; retain only the sanitized detail.
    const failure = new Error(`CLI fixture preparation failed: ${detail}`);
    // The 0600 file survives cleanup failure so the controller can retry the same owned IDs.
    try {
      await cleanupApiKeyCliFixture({ fixturePath });
    } catch (cleanup) {
      throw new AggregateError([failure, cleanup], "CLI fixture preparation and cleanup failed; fixture retained.", { cause: cleanup });
    }
    throw failure;
  }
}

export async function cleanupApiKeyCliFixture({ fixturePath }) {
  const stat = await lstat(fixturePath);
  assert.ok(stat.isFile() && !stat.isSymbolicLink() && (stat.mode & 0o077) === 0, "Fixture requires a regular 0600 file.");
  const fixture = JSON.parse(await readFile(fixturePath, "utf8"));
  assert.match(fixture.userId, /^usr_cli_[a-f0-9-]+$/);
  assert.match(fixture.teamId, /^team_cli_a_[a-f0-9-]+$/);
  assert.match(fixture.otherTeamId, /^team_cli_b_[a-f0-9-]+$/);
  const { queryLocalD1, sqlStringLiteral: q } = await loadFixtureModules({ endpoint: fixture.endpoint });
  await queryLocalD1({ sql: `
    DELETE FROM api_key WHERE userId=${q(fixture.userId)};
    DELETE FROM team_membership WHERE userId=${q(fixture.userId)};
    DELETE FROM team WHERE id IN (${q(fixture.teamId)},${q(fixture.otherTeamId)});
    DELETE FROM user WHERE id=${q(fixture.userId)};
  ` });
  const counts = await queryLocalD1({ sql: `SELECT
    (SELECT count(*) FROM api_key WHERE userId=${q(fixture.userId)}),
    (SELECT count(*) FROM team_membership WHERE userId=${q(fixture.userId)}),
    (SELECT count(*) FROM team WHERE id IN (${q(fixture.teamId)},${q(fixture.otherTeamId)})),
    (SELECT count(*) FROM user WHERE id=${q(fixture.userId)});` });
  assert.equal(counts, "0|0|0|0", "Owned CLI fixture rows must be gone before deleting the fixture file.");
  await rm(fixturePath);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv[2], "cleanup", "Usage: node tests/consumers/api-key-cli.fixture.mjs cleanup FIXTURE_PATH");
  assert.ok(process.argv[3], "An explicit fixture path is required.");
  await cleanupApiKeyCliFixture({ fixturePath: resolve(process.argv[3]) });
  process.stdout.write("CLI fixture cleanup: api_key=0 membership=0 team=0 user=0; fixture removed\n");
}
