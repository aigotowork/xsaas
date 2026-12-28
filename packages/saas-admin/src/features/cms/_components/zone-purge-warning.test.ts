import { describe, expect, test } from "vitest";

import { CMS_CACHE_PURGE_OK, CMS_PURGE_STATUS } from "@xsaas/saas-server/runtime/policy/cache/cache-purge.ts";

import { hasCmsPostCommitFailure, selectCmsPurgeWarning } from "./zone-purge-warning";

const ZONE_FAILED = { ...CMS_CACHE_PURGE_OK, zone: CMS_PURGE_STATUS.FAILED };
const ZONE_UNCONFIGURED = { ...CMS_CACHE_PURGE_OK, zone: CMS_PURGE_STATUS.UNCONFIGURED };
const WORKERS_CACHE_FAILED = { ...CMS_CACHE_PURGE_OK, workersCache: CMS_PURGE_STATUS.FAILED };
// The action field alone decides the warning: no separate zone config read can disagree with it.
describe("CMS purge warning", () => {
  test("distinguishes failed effects from accepted background work and optional configuration", () => {
    expect(hasCmsPostCommitFailure({ commit: "committed", effects: { search: "failed", cache: "ok" } })).toBe(true);
    expect(hasCmsPostCommitFailure({ commit: "committed", effects: { warm: "skipped_dependency" } })).toBe(true);
    expect(hasCmsPostCommitFailure({ commit: "committed", effects: { warm: "scheduled", workersCache: "unconfigured" } })).toBe(false);
    expect(hasCmsPostCommitFailure(undefined)).toBe(false);
  });

  test("a clean write and a write with no outcome show no warning", () => {
    expect(selectCmsPurgeWarning(CMS_CACHE_PURGE_OK)).toBeNull();
    expect(selectCmsPurgeWarning(undefined)).toBeNull();
  });

  test("each failed or unconfigured kind shows its own warning", () => {
    const warnings = [ZONE_FAILED, WORKERS_CACHE_FAILED, ZONE_UNCONFIGURED].map(selectCmsPurgeWarning);

    expect(warnings).not.toContain(null);
    expect(new Set(warnings).size).toBe(warnings.length);
  });

  // A retry fixes a failure, so it goes before the config warning that a save cannot fix.
  test("a failure outranks a missing zone config", () => {
    expect(selectCmsPurgeWarning({ zone: CMS_PURGE_STATUS.FAILED, workersCache: CMS_PURGE_STATUS.FAILED }))
      .toBe(selectCmsPurgeWarning(ZONE_FAILED));
    expect(selectCmsPurgeWarning({ ...WORKERS_CACHE_FAILED, zone: CMS_PURGE_STATUS.UNCONFIGURED }))
      .toBe(selectCmsPurgeWarning(WORKERS_CACHE_FAILED));
  });

  // Local workerd has no Workers Caching layer, so there is no edge copy to warn about.
  test("an unavailable Workers Caching purge shows no warning", () => {
    expect(selectCmsPurgeWarning({ ...CMS_CACHE_PURGE_OK, workersCache: CMS_PURGE_STATUS.UNCONFIGURED }))
      .toBeNull();
  });
});
