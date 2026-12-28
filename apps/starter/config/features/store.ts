/** @aiPurpose Primary D1 reads and revision-checked atomic feature override/history writes. */
import "server-only";

import { desc, inArray } from "drizzle-orm";

import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { featureOverrideChangeTable, featureOverrideTable } from "@xsaas/saas-server/modules/configuration/storage/feature-flags-schema.ts";
import { FEATURE_KEYS, FEATURE_OVERRIDE_ACTOR_MAX_LENGTH, FEATURE_OVERRIDE_ERRORS, FEATURE_OVERRIDE_HISTORY_LIMIT, FEATURE_OVERRIDE_REASON_MAX_LENGTH, type FeatureOverride, type FeatureOverrideChange, type UpdateFeatureOverrideInput } from "./contracts";

/**
 * @aiPurpose Read declared durable overrides without a cross-request cache.
 * @aiUsage Runtime selection calls once per request; failure must block feature admission.
 */
export async function readFeatureOverrides(): Promise<FeatureOverride[]> {
  try {
    return await getDB().select().from(featureOverrideTable)
      .where(inArray(featureOverrideTable.key, FEATURE_KEYS));
  } catch (cause) {
    throw new Error(FEATURE_OVERRIDE_ERRORS.unavailable, { cause });
  }
}

/**
 * @aiPurpose Commit an optimistic override and its immutable reason/actor record together.
 * @aiUsage Call only after current platform-admin authorization; stale revisions throw conflict.
 */
export async function updateFeatureOverride(input: UpdateFeatureOverrideInput): Promise<FeatureOverride> {
  validateUpdate(input);
  const { key, value, expectedRevision } = input;
  const storedValue = value === null ? null : Number(value);
  const reason = input.reason.trim();
  const actorId = input.actorId.trim();
  const updatedAt = new Date().toISOString();
  const revision = expectedRevision + 1;
  let results: D1Result[];
  try {
    const session = getDB().$client;
    // The conditional history insert owns the revision check. Batch isolation keeps its
    // decision valid for the following upsert; changes() suppresses the losing writer.
    results = await session.batch([
      session.prepare(`INSERT INTO feature_override_change
        (key, revision, previousValue, value, reason, actorId, changedAt)
        SELECT ?, ?, (SELECT overrideValue FROM feature_override WHERE key = ?), ?, ?, ?, ?
        WHERE COALESCE((SELECT revision FROM feature_override WHERE key = ?), 0) = ?`)
        .bind(key, revision, key, storedValue, reason, actorId, updatedAt, key, expectedRevision),
      session.prepare(`INSERT INTO feature_override
        (key, overrideValue, revision, updatedAt, updatedByUserId)
        SELECT ?, ?, ?, ?, ? WHERE changes() = 1
        ON CONFLICT(key) DO UPDATE SET overrideValue = excluded.overrideValue,
          revision = excluded.revision, updatedAt = excluded.updatedAt,
          updatedByUserId = excluded.updatedByUserId`)
        .bind(key, storedValue, revision, updatedAt, actorId),
    ]);
  } catch (cause) {
    throw new Error(FEATURE_OVERRIDE_ERRORS.unavailable, { cause });
  }
  if (results[0].meta.changes !== 1) {
    throw new Error(FEATURE_OVERRIDE_ERRORS.conflict);
  }
  return { key, overrideValue: value, revision, updatedAt, updatedByUserId: actorId };
}

/**
 * @aiPurpose Supply bounded recent operational history with stable ordering and safe fields.
 * @aiUsage Admin callers authorize first; actor IDs and reasons remain staff-only content.
 */
export async function listFeatureOverrideHistory(): Promise<FeatureOverrideChange[]> {
  try {
    return await getDB().select().from(featureOverrideChangeTable)
      .where(inArray(featureOverrideChangeTable.key, FEATURE_KEYS))
      .orderBy(desc(featureOverrideChangeTable.changedAt), desc(featureOverrideChangeTable.revision), featureOverrideChangeTable.key)
      .limit(FEATURE_OVERRIDE_HISTORY_LIMIT);
  } catch (cause) {
    throw new Error(FEATURE_OVERRIDE_ERRORS.unavailable, { cause });
  }
}

function validateUpdate(input: UpdateFeatureOverrideInput): void {
  if (!input || !FEATURE_KEYS.includes(input.key)
    || (input.value !== null && typeof input.value !== "boolean")
    || !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0
    || input.expectedRevision >= Number.MAX_SAFE_INTEGER
    || typeof input.reason !== "string" || !input.reason.trim() || input.reason.length > FEATURE_OVERRIDE_REASON_MAX_LENGTH
    || typeof input.actorId !== "string" || !input.actorId.trim() || input.actorId.length > FEATURE_OVERRIDE_ACTOR_MAX_LENGTH) {
    throw new Error(FEATURE_OVERRIDE_ERRORS.invalid);
  }
}
