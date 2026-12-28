/** @aiPurpose Configure native Worker integration tests with selected application inputs and isolated bindings. */
import { cloudflareTest, type D1Migration } from "@cloudflare/vitest-plugin";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { appAliases } from "./packages/tooling/src/application/context.mjs";
import { applicationTestPaths, checkApplication } from "./scripts/checks/application.mjs";
import { importNativePackage } from "./scripts/checks/native-import.mjs";
import { defineConfig, type ViteUserConfig } from "vitest/config";
import { unstable_splitSqlQuery } from "wrangler";
import type { ContentConfig } from "@xsaas/saas-server/modules/content/contracts.ts";
import {
  INTEGRATION_SHARD_ENV,
  INTEGRATION_WORKERS_PER_SHARD,
  selectShardCacheDir,
} from "@xsaas/tooling/utils/integration-shards.mjs";
import { rejectNextRuntimeInternals, vinextTestAliases } from "./tests/vinext-test-runtime.ts";
import { INTEGRATION_OPTIMIZED_DEPENDENCIES } from "@xsaas/tooling/build/integration-optimized-dependencies.ts";
import { openApiDocument } from "@xsaas/tooling/build/openapi-document.ts";
import { vinextCacheAdaptersModule } from "@xsaas/tooling/build/vinext-cache-config.ts";

function readNestedD1Migrations(migrationsPath: string): D1Migration[] {
  const migrationsDirectory = migrationsPath;
  const names = readdirSync(migrationsDirectory, { withFileTypes: true })
    .filter((entry) => {
      return entry.isDirectory()
        && existsSync(join(migrationsDirectory, entry.name, "migration.sql"));
    })
    .map((entry) => `${entry.name}/migration.sql`)
    .sort();

  return names.map((name) => ({
    name,
    queries: unstable_splitSqlQuery(readFileSync(join(migrationsDirectory, name), "utf8")),
  }));
}

/** @aiPurpose Preserve the complete native integration fixture for the explicitly selected application.
 * @aiUsage Await this factory before extending consumer discovery; selected content loads during bootstrap.
 */
export default defineConfig(async (): Promise<ViteUserConfig> => {
  const application = checkApplication();
  const paths = applicationTestPaths({ application });
  const [{ contentFiles }, { readSiteBuildConfig }]: [typeof import("@xsaas/tooling/build/content/plugin.ts"), typeof import("@xsaas/tooling/build/site-build-config.ts")] = await Promise.all([
    importNativePackage({ specifier: "@xsaas/tooling/build/content/plugin.ts" }),
    importNativePackage({ specifier: "@xsaas/tooling/build/site-build-config.ts" }),
  ]);
  const siteBuildConfig = readSiteBuildConfig({ mode: "test", context: application });
  const { contentConfig }: { contentConfig: ContentConfig } = await importNativePackage({ specifier: pathToFileURL(join(application.configRoot, "content-sources.ts")).href });

  return {
    cacheDir: selectShardCacheDir({ shard: process.env[INTEGRATION_SHARD_ENV], context: application }),
    // `vite.config.ts` injects the build id; the cache keys that carry it need one here too.
    define: {
      __MARKDOWN_BUILD_ID__: JSON.stringify("test-build-id"),
      __CMS_ENABLED__: JSON.stringify(siteBuildConfig.cmsEnabled),
      __SEO_INDEXING_ENABLED__: JSON.stringify(siteBuildConfig.seoIndexingEnabled),
    },
    logLevel: "error",
    plugins: [
      contentFiles({ config: contentConfig, rootDir: application.appRoot, release: "integration-build" }),
      openApiDocument({ cmsEnabled: siteBuildConfig.cmsEnabled }),
      vinextCacheAdaptersModule(),
      rejectNextRuntimeInternals(),
      cloudflareTest(async () => ({
        miniflare: {
          compatibilityDate: "2026-04-21",
          compatibilityFlags: ["nodejs_compat", "global_fetch_strictly_public"],
          bindings: {
            APP_TEST_MODE: "true",
            AUTH_SECRET: "integration-auth-secret-for-local-tests-only-32",
            ICONIFY_API_ORIGIN: "https://api.iconify.design",
            EMAIL_FROM: "no-reply@example.com",
            EMAIL_FROM_NAME: "Integration Tests",
            EMAIL_REPLY_TO: "reply@example.com",
            TEST_MIGRATIONS: readNestedD1Migrations(application.migrationRoot),
          },
          d1Databases: {
            D1_DB: {
              id: `${application.id}-integration-db`,
            },
          },
          kvNamespaces: {
            KV_STORE: {
              id: `${application.id}-integration-kv`,
            },
            // Mirrors wrangler.jsonc: a second binding onto the same namespace id, so the tests
            // exercise the real prefix coexistence rather than an isolated store.
            OAUTH_KV: {
              id: `${application.id}-integration-kv`,
            },
          },
          queueProducers: {
            SCHEDULER_QUEUE: {
              queueName: `${application.id}-integration-scheduler`,
            },
          },
          r2Buckets: ["R2_BUCKET"],
        },
      })),
    ],
    resolve: {
      alias: [
        { find: "server-only", replacement: fileURLToPath(new URL("./empty.js", import.meta.resolve("server-only"))) },
        ...Object.entries(vinextTestAliases).map(([find, replacement]) => ({ find, replacement })),
        ...appAliases(application).vite,
      ],
    },
    test: {
      deps: {
        optimizer: {
          ssr: {
            enabled: true,
            include: INTEGRATION_OPTIMIZED_DEPENDENCIES,
            // Workerd supplies node: modules through nodejs_compat; keep native runtime imports.
            rolldownOptions: { external: [/^node:/] },
          },
        },
      },
      include: paths.integration,
      reporters: process.env.GITHUB_ACTIONS === "true" ? ["dot", "github-actions"] : ["default"],
      setupFiles: ["./tests/integration/apply-d1-migrations.ts"],
      testTimeout: 15_000,
      maxWorkers: INTEGRATION_WORKERS_PER_SHARD,
    },
  };
});
