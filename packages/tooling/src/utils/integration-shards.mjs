import path from "node:path";
import { resolveApplicationContext } from "../application/context.mjs";

// Each shard is one Vitest process whose main thread feeds its `workerd` runners, so a shard needs
// a core of its own. Measured on 4 and 6 cores: more workers per shard only wait on that thread.
const CPUS_PER_SHARD = 2;
const MAX_SHARDS = 2;
export const INTEGRATION_WORKERS_PER_SHARD = 3;

/** Shared with `vitest.integration.config.ts`, so the runner counts the files Vitest will run. */
export const INTEGRATION_TEST_FILES = integrationTestFiles();
/** Set by the runner on each shard process; read by `vitest.integration.config.ts`. */
export const INTEGRATION_SHARD_ENV = "INTEGRATION_TEST_SHARD";
export function integrationTestFiles({ context = resolveApplicationContext() } = {}) {
  const app = path.relative(context.repoRoot, context.appRoot).split(path.sep).join("/");
  return ["tests/integration/**/*.test.ts", `${app}/tests/integration/**/*.test.ts`];
}

/**
 * How many integration shards to run side by side, and how many test files each runs at once.
 * Vitest fails a shard that gets no files, so there are never more shards than files.
 * @param {{ cpuCount: number, testFileCount: number }} params
 * @returns {{ shardCount: number, workersPerShard: number }}
 */
export function selectShardPlan({ cpuCount, testFileCount }) {
  return {
    shardCount: Math.max(1, Math.min(MAX_SHARDS, testFileCount, Math.floor(cpuCount / CPUS_PER_SHARD))),
    workersPerShard: INTEGRATION_WORKERS_PER_SHARD,
  };
}

/**
 * Vite commits its dependency optimizer cache with renames and no lock across processes, so
 * shards that share one cache can fail on a cold start. Each shard gets its own selected-app cache;
 * an unsharded run uses that application's separate single-run cache.
 * @param {{ shard: string | undefined, context?: import('../application/context.mjs').ApplicationContext }} params
 * @returns {string}
 */
export function selectShardCacheDir({ shard, context = resolveApplicationContext() }) {
  return path.join(context.cacheRoot, "integration", shard ? `shard-${shard}` : "single");
}
