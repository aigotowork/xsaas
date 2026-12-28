/** @aiPurpose Real D1 feature compare-and-set, audit atomicity, safe history and fresh reads. */
import { env } from "cloudflare:workers";
import { beforeEach, expect, test } from "vitest";

import { FEATURE_KEYS, FEATURE_OVERRIDE_ACTOR_MAX_LENGTH, FEATURE_OVERRIDE_ERRORS, FEATURE_OVERRIDE_HISTORY_LIMIT, FEATURE_OVERRIDE_REASON_MAX_LENGTH, type UpdateFeatureOverrideInput } from "@xsaas/app/config/features/contracts.ts";
import { getRuntimeFeatures } from "@xsaas/app/config/features/runtime.ts";
import { listFeatureOverrideHistory, readFeatureOverrides, updateFeatureOverride } from "@xsaas/app/config/features/store.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { featureOverrideChangeTable, featureOverrideTable } from "@xsaas/saas-server/modules/configuration/storage/feature-flags-schema.ts";

const command: UpdateFeatureOverrideInput = {
  key: "googleLogin", value: false, expectedRevision: 0,
  reason: "Provider maintenance", actorId: "admin-fixture",
};

beforeEach(async () => {
  await env.D1_DB.prepare("DROP TRIGGER IF EXISTS reject_feature_override").run();
  await getDB().delete(featureOverrideChangeTable);
  await getDB().delete(featureOverrideTable);
});

test("create, update and inherit retain every revision and previous value", async () => {
  const initial = await updateFeatureOverride(command);
  expect(initial).toMatchObject({ key: command.key, revision: 1, overrideValue: false, updatedByUserId: command.actorId });
  expect(Number.isNaN(Date.parse(initial.updatedAt))).toBe(false);
  await updateFeatureOverride({ ...command, value: true, expectedRevision: 1 });
  const reset = await updateFeatureOverride({ ...command, value: null, expectedRevision: 2 });
  expect(reset).toMatchObject({ revision: 3, overrideValue: null });
  expect(await readFeatureOverrides()).toEqual([reset]);
  expect(await listFeatureOverrideHistory()).toMatchObject([
    { key: command.key, revision: 3, previousValue: true, value: null, actorId: command.actorId, reason: command.reason },
    { revision: 2, previousValue: false, value: true },
    { revision: 1, previousValue: null, value: false },
  ]);
});

test("stale create, update and reset are rejected without extra audit records", async () => {
  await expect(updateFeatureOverride({ ...command, expectedRevision: 1 })).rejects.toThrow(FEATURE_OVERRIDE_ERRORS.conflict);
  await updateFeatureOverride(command);
  await expect(updateFeatureOverride(command)).rejects.toThrow(FEATURE_OVERRIDE_ERRORS.conflict);
  await updateFeatureOverride({ ...command, value: null, expectedRevision: 1 });
  for (const value of [true, false, null]) {
    await expect(updateFeatureOverride({ ...command, value, expectedRevision: 1 })).rejects.toThrow(FEATURE_OVERRIDE_ERRORS.conflict);
  }
  await expect(updateFeatureOverride(command)).rejects.toThrow(FEATURE_OVERRIDE_ERRORS.conflict);
  expect(await readFeatureOverrides()).toMatchObject([{ revision: 2, overrideValue: null }]);
  expect(await listFeatureOverrideHistory()).toHaveLength(2);
});

test.each([0, 1, 2])("concurrent editors have one winner at revision %s including retained inherit", async (revision) => {
  for (let previous = 0; previous < revision; previous++) {
    await updateFeatureOverride({ ...command, value: previous === 1 ? null : false, expectedRevision: previous });
  }
  const results = await Promise.allSettled([
    updateFeatureOverride({ ...command, expectedRevision: revision, value: true, actorId: "first-admin" }),
    updateFeatureOverride({ ...command, expectedRevision: revision, value: false, actorId: "second-admin" }),
    updateFeatureOverride({ ...command, expectedRevision: revision, value: null, actorId: "third-admin" }),
  ]);
  expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  const failures = results.filter((result) => result.status === "rejected");
  expect(failures).toHaveLength(2);
  for (const result of failures) {
    expect(result.reason).toMatchObject({ message: FEATURE_OVERRIDE_ERRORS.conflict });
  }
  const [persisted] = await readFeatureOverrides();
  const history = await listFeatureOverrideHistory();
  expect(persisted.revision).toBe(revision + 1);
  expect(history).toHaveLength(revision + 1);
  expect(history[0]).toMatchObject({ value: persisted.overrideValue, actorId: persisted.updatedByUserId, revision: persisted.revision });
});

test.each([0, 1])("a failed durable write rolls back its history at revision %s", async (revision) => {
  if (revision === 1) {
    await updateFeatureOverride(command);
  }
  const before = await readFeatureOverrides();
  await env.D1_DB.prepare(`CREATE TRIGGER reject_feature_override BEFORE INSERT ON feature_override
    BEGIN SELECT RAISE(ABORT, 'fixture write failure'); END`).run();
  await expect(updateFeatureOverride({ ...command, expectedRevision: revision, value: true }))
    .rejects.toThrow(FEATURE_OVERRIDE_ERRORS.unavailable);
  expect(await readFeatureOverrides()).toEqual(before);
  expect(await listFeatureOverrideHistory()).toHaveLength(revision);
});

test("new runtime reads immediately observe each committed override and inherit", async () => {
  const initial = (await getRuntimeFeatures()).googleLogin;
  await updateFeatureOverride(command);
  expect((await getRuntimeFeatures()).googleLogin).toMatchObject({ requested: false, enabled: false, revision: 1 });
  await updateFeatureOverride({ ...command, expectedRevision: 1, value: true });
  expect((await getRuntimeFeatures()).googleLogin).toMatchObject({ requested: true, configured: initial.configured, enabled: initial.configured, revision: 2 });
  await updateFeatureOverride({ ...command, expectedRevision: 2, value: null });
  expect((await getRuntimeFeatures()).googleLogin).toMatchObject({ requested: initial.defaultValue, overrideValue: null, revision: 3 });
});

test("independent declared features can be changed concurrently without sharing revisions", async () => {
  await Promise.all(FEATURE_KEYS.map((key) => updateFeatureOverride({ ...command, key })));
  const features = await getRuntimeFeatures();
  for (const key of FEATURE_KEYS) {
    expect(features[key]).toMatchObject({ requested: false, enabled: false, revision: 1 });
  }
  expect(await listFeatureOverrideHistory()).toHaveLength(FEATURE_KEYS.length);
});

test("unavailable override storage fails explicitly instead of restoring defaults", async () => {
  await env.D1_DB.prepare("ALTER TABLE feature_override RENAME TO fixture_feature_override_unavailable").run();
  try {
    await expect(readFeatureOverrides()).rejects.toThrow(FEATURE_OVERRIDE_ERRORS.unavailable);
    await expect(getRuntimeFeatures()).rejects.toThrow(FEATURE_OVERRIDE_ERRORS.unavailable);
    await expect(updateFeatureOverride(command)).rejects.toThrow(FEATURE_OVERRIDE_ERRORS.unavailable);
    expect(await listFeatureOverrideHistory()).toEqual([]);
  } finally {
    await env.D1_DB.prepare("ALTER TABLE fixture_feature_override_unavailable RENAME TO feature_override").run();
  }
});

test("invalid runtime inputs never create state or history", async () => {
  const invalid = [
    { key: "__proto__" }, { key: "undeclared" }, { value: "true" }, { value: 0 }, { value: undefined },
    { reason: " " }, { reason: "x".repeat(FEATURE_OVERRIDE_REASON_MAX_LENGTH + 1) }, { reason: null },
    { actorId: " " }, { actorId: "x".repeat(FEATURE_OVERRIDE_ACTOR_MAX_LENGTH + 1) }, { actorId: null },
    { expectedRevision: -1 }, { expectedRevision: 0.5 }, { expectedRevision: Number.NaN },
    { expectedRevision: Number.MAX_SAFE_INTEGER }, { expectedRevision: "0" },
  ];
  for (const change of invalid) {
    await expect(updateFeatureOverride({ ...command, ...change } as UpdateFeatureOverrideInput))
      .rejects.toThrow(FEATURE_OVERRIDE_ERRORS.invalid);
  }
  expect(await readFeatureOverrides()).toEqual([]);
  expect(await listFeatureOverrideHistory()).toEqual([]);
});

test("history is bounded, newest first, and preserves user-authored text as plain data", async () => {
  for (let revision = 0; revision <= FEATURE_OVERRIDE_HISTORY_LIMIT; revision++) {
    await updateFeatureOverride({ ...command, expectedRevision: revision, reason: "  <script>fixture</script>  " });
  }
  const history = await listFeatureOverrideHistory();
  expect(history).toHaveLength(FEATURE_OVERRIDE_HISTORY_LIMIT);
  expect(history[0].revision).toBe(FEATURE_OVERRIDE_HISTORY_LIMIT + 1);
  expect(history.at(-1)?.revision).toBe(2);
  expect(history[0].reason).toBe("<script>fixture</script>");
  expect(Object.keys(history[0]).sort()).toEqual(["actorId", "changedAt", "key", "previousValue", "reason", "revision", "value"]);
  expect(await getDB().select().from(featureOverrideChangeTable)).toHaveLength(FEATURE_OVERRIDE_HISTORY_LIMIT + 1);
});

test("unknown persisted keys never expand runtime or history contracts", async () => {
  await env.D1_DB.prepare(`INSERT INTO feature_override (key,overrideValue,revision,updatedAt,updatedByUserId)
    VALUES ('undeclared',1,1,?,?)`).bind(new Date().toISOString(), command.actorId).run();
  await env.D1_DB.prepare(`INSERT INTO feature_override_change (key,revision,previousValue,value,reason,actorId,changedAt)
    VALUES ('undeclared',1,NULL,1,?,?,?)`).bind(command.reason, command.actorId, new Date().toISOString()).run();
  expect(await readFeatureOverrides()).toEqual([]);
  expect(await listFeatureOverrideHistory()).toEqual([]);
  expect(Object.keys(await getRuntimeFeatures())).toEqual(FEATURE_KEYS);
});
