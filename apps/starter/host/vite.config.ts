/** @aiPurpose Compose Vinext and Cloudflare builds with explicit local sandbox admission and resource metadata. */
import vinext from "vinext";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { appAliases, resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";
import { loadCheckoutExecutionFixture } from "@xsaas/tooling/promotion/stripe-sandbox/checkout-recovery/integration/fixture.ts";
import { loadSandboxRenewalFixture } from "@xsaas/tooling/promotion/stripe-sandbox/subscription-renewal/integration/lifecycle.mjs";
import { defineConfig } from "vite";

import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { imagesOptimizer } from "@vinext/cloudflare/images/images-optimizer";
import { analyzeBundle } from "@xsaas/tooling/build/vite-bundle-analyzer.ts";
import { browserAssetCache } from "@xsaas/tooling/build/browser-asset-cache.ts";
import { openApiDocument } from "@xsaas/tooling/build/openapi-document.ts";
import { VINEXT_CACHE_CONFIG } from "@xsaas/tooling/build/vinext-cache-config.ts";
import { getSchedulerMaxRetries, getSchedulerQueueName } from "@xsaas/tooling/build/wrangler-config.ts";
import { readSiteBuildConfig } from "@xsaas/tooling/build/site-build-config.ts";
import { readExternalResourceMetadata } from "@xsaas/tooling/build/external-resource-metadata.ts";
import { contentFiles } from "@xsaas/tooling/build/content/plugin.ts";
import type { ContentConfig } from "@xsaas/saas-server/modules/content/contracts.ts";
import { validateContentConfig } from "@xsaas/saas-server/modules/content/configuration.ts";
import { inspectionPlugins } from "../../../tools/inspection/vite.ts";
import { buildPerformance } from "../../../tools/check-performance/build.ts";
import { resolveHostDevelopmentRuntime } from "@xsaas/tooling/build/host-development-runtime.ts";

// `no_bundle: true` uploads every chunk as its own Worker module, and the isolate pays to load and
// install each one. These groups merge the many tiny chunks.
const STARTUP_CHUNK_PRIORITY = -1;
const LAZY_CHUNK_PRIORITY = -2;

const MARKDOWN_BUILD_ID =
  process.env.GITHUB_SHA?.trim() ||
  process.env.CF_PAGES_COMMIT_SHA?.trim() ||
  Date.now().toString(36);

// Rolldown `codeSplitting` for the two server builds. The `$initial` tag matches only the entry's
// static graph, so the "startup" group takes the cold-start modules and the "lazy" group takes the
// rest. `entriesAware` then splits that rest by the dynamic entries that reach it, which is what
// keeps an `await import()` boundary a boundary. See docs/worker-hot-path-and-bundle-size.md.
// Vinext resolves its cacheability manifest to the literal external "./__vinext_cacheability_manifest.js",
// which rolldown never rewrites per chunk. The startup chunk imports it, so it must sit at the
// bundle root beside the manifest; every other chunk keeps vinext's `_next/static/` path.
const STARTUP_CHUNK_NAME = "startup";
const SERVER_CHUNK_FILE_NAMES = "_next/static/[name]-[hash].js";

function serverChunkFileNames(chunk: { name: string }): string {
  return chunk.name === STARTUP_CHUNK_NAME ? "[name]-[hash].js" : SERVER_CHUNK_FILE_NAMES;
}

function serverCodeSplitting() {
  return {
    groups: [
      // A `tags` group outranks `priority` in rolldown 1.2.5, so this one also takes React from
      // vinext's `framework` group. That group only shields an `app/global-not-found.tsx` from the
      // root layout's CSS (cloudflare/vinext#1549); this app has none. Add one, restore the split.
      { name: STARTUP_CHUNK_NAME, tags: ["$initial" as const], priority: STARTUP_CHUNK_PRIORITY },
      {
        name: "lazy",
        priority: LAZY_CHUNK_PRIORITY,
        // No `entriesAwareMergeThreshold`: it folds a chunk that only `import()` reaches into a
        // static neighbour, which made a throwing optional-peer stub run on every server action.
        entriesAware: true,
      },
    ],
  };
}

export default defineConfig(async ({ mode, command, isPreview }) => {
  const context = resolveApplicationContext();
  const development = resolveHostDevelopmentRuntime({ context, command, isPreview });
  // Vite loads this config before its returned aliases are available.
  const { contentConfig }: { contentConfig: ContentConfig } = await import(
    pathToFileURL(resolve(context.configRoot, "content-sources.ts")).href
  );
  const checkout = await loadCheckoutBuildFixture(context);
  const renewal = await loadRenewalBuildFixture(context);
  const { cmsEnabled, seoIndexingEnabled } = readSiteBuildConfig({ mode, context });
  const configurationErrors = validateContentConfig({ config: contentConfig, cmsEnabled });
  if (configurationErrors.length > 0) {
    throw new Error(`Invalid content configuration: ${configurationErrors.join(", ")}`);
  }
  return {
    root: context.hostRoot,
    publicDir: context.publicRoot,
    envDir: context.hostRoot,
    cacheDir: checkout?.cacheDir ?? renewal?.cacheDir ?? resolve(context.cacheRoot, "host/vite"),
    server: {
      port: context.ports.host,
      strictPort: true,
      // Agent integration copies contain tsconfigs that must not invalidate the application graph.
      watch: { ignored: ["**/.hcom/**"] },
    },
    define: {
      __MARKDOWN_BUILD_ID__: JSON.stringify(MARKDOWN_BUILD_ID),
      __SCHEDULER_QUEUE_NAME__: JSON.stringify(getSchedulerQueueName({ context })),
      __SCHEDULER_MAX_RETRIES__: JSON.stringify(getSchedulerMaxRetries({ context })),
      __CMS_ENABLED__: JSON.stringify(cmsEnabled),
      __SEO_INDEXING_ENABLED__: JSON.stringify(seoIndexingEnabled),
      __EXTERNAL_RESOURCE_METADATA__: JSON.stringify(readExternalResourceMetadata({ mode, context })),
    },
    optimizeDeps: {
      include: [
        "use-sync-external-store/shim",
        "use-sync-external-store/shim/with-selector",
      ],
      exclude: [
        // Do NOT pre-bundle use-intl: Vite would inline a second copy of its React context, so the
        // provider and the hooks would read different IntlContext instances. Excluding keeps one.
        "use-intl",
        // TODO Check if future version of @base-ui are optimized for Vite and remove from this list
        "@base-ui/react",
        "@base-ui/utils",
        "@tiptap/core",
        // Pre-bundling this while its @tiptap/core peer is excluded made the RSC dep
        // optimizer prune the cached chunk mid-request ("file does not exist at
        // .vite/deps_rsc/@tiptap_markdown.js" 500s on /docs/*).
        "@tiptap/markdown",
        "@tiptap/pm",
        "@tiptap/static-renderer",
        "prosemirror-model",
        "prosemirror-state",
        "prosemirror-transform",
        "prosemirror-view",
      ],
    },
    resolve: {
      // ProLayout imports icon shortcuts whose CommonJS wrappers fail in Workers SSR.
      alias: [...appAliases(context).vite, {
        find: /^@ant-design\/icons\/([A-Z]\w*(?:Outlined|Filled|TwoTone))(?:\.js)?$/,
        replacement: "@ant-design/icons/es/icons/$1",
      }],
      dedupe: [
        "react",
        "react-dom",
        // One physical copy of use-intl, so the provider and client hooks share one IntlContext.
        "use-intl",
        "@tiptap/core",
        "@tiptap/pm",
        "@tiptap/static-renderer",
        "prosemirror-model",
        "prosemirror-state",
        "prosemirror-transform",
        "prosemirror-view",
      ],
    },
    ssr: {
      noExternal: [/^@tiptap\//, /^prosemirror-/],
    },
    build: {
      outDir: context.hostOutputRoot,
      // Vinext otherwise clears the shared dist root; each environment cleans its own output.
      emptyOutDir: false,
      rolldownOptions: {
        // Skip unused re-exports before transforms; these libraries declare their side effects.
        experimental: { lazyBarrel: true },
      },
    },
    environments: {
      // Vinext rewrites server icon imports; the browser needs one optimized module, not the catalogue's files.
      client: { build: { emptyOutDir: true }, optimizeDeps: {
        include: [
          "lucide-react",
          // RSC can reference unbundled AntD modules; their CommonJS imports still need interop.
          "antd > classnames",
          "antd > copy-to-clipboard",
          "antd > dayjs",
          "antd > dayjs/plugin/advancedFormat",
          "antd > dayjs/plugin/customParseFormat",
          "antd > dayjs/plugin/localeData",
          "antd > dayjs/plugin/weekOfYear",
          "antd > dayjs/plugin/weekYear",
          "antd > dayjs/plugin/weekday",
          "antd > @ant-design/react-slick > json2mq",
          "antd > rc-util > react-is",
        ],
        // RSC references these client boundaries directly; keep their context out of the icon bundle.
        exclude: ["lucide-react/dist/esm/Icon.mjs", "lucide-react/dist/esm/context.mjs"],
        rolldownOptions: {
          // Bare exclusions do not match Lucide's internal relative imports.
          external: /\/lucide-react\/dist\/esm\/(?:Icon|context)\.mjs$/,
          makeAbsoluteExternalsRelative: false,
        },
      } },
      rsc: {
        optimizeDeps: {
          exclude: ["lucide-react"],
          // Lazy auth imports otherwise discover core subpaths in successive runtime reloads.
          include: ["@better-auth/core", "@better-auth/core/**"],
        },
        build: {
          emptyOutDir: true,
          sourcemap: true,
          rolldownOptions: {
            // Embedded dependency sources exceed Cloudflare's 60 MiB sourcemap limit.
            output: { codeSplitting: serverCodeSplitting(), chunkFileNames: serverChunkFileNames, sourcemapExcludeSources: true },
          },
        },
      },
      ssr: {
        optimizeDeps: { exclude: ["lucide-react"] },
        build: {
          emptyOutDir: true,
          sourcemap: true,
          rolldownOptions: {
            output: { codeSplitting: serverCodeSplitting(), chunkFileNames: serverChunkFileNames, sourcemapExcludeSources: true },
          },
        },
      },
    },
    plugins: [
      ...buildPerformance(),
      browserAssetCache({ release: MARKDOWN_BUILD_ID }),
      openApiDocument({ cmsEnabled }),
      contentFiles({ config: contentConfig, rootDir: context.appRoot, release: MARKDOWN_BUILD_ID }),
      vinext({
        appDir: resolve(context.hostRoot, "src"),
        rscOutDir: resolve(context.hostOutputRoot, "server"),
        ssrOutDir: resolve(context.hostOutputRoot, "server/ssr"),
        clientOutDir: resolve(context.hostOutputRoot, "client"),
        cache: VINEXT_CACHE_CONFIG,
        // Backs `/_next/image` with the Cloudflare Images binding (env.IMAGES).
        // Handled inside vinext/server/fetch-handler, which worker-entrypoint.ts wraps.
        images: {
          optimizer: imagesOptimizer(),
        },
      }),
      cloudflare({
        configPath: checkout?.configPath ?? renewal?.configPath ?? development.configPath,
        persistState: { path: development.stateRoot },
        viteEnvironment: {
          name: "rsc",
          childEnvironments: ["ssr"],
        },
        // The plugin read this variable itself up to 1.64; offline dev (docs/cursor-cloud-environment.md) needs it.
        remoteBindings: !checkout && !renewal && process.env.CLOUDFLARE_VITE_FORCE_LOCAL !== "true",
      }),
      tailwindcss(),
      ...await inspectionPlugins({ command, mode, surface: "app", context }),
      ...(process.env.ANALYZE_BUNDLE ? [analyzeBundle()] : []),
    ],
  };
});

async function loadCheckoutBuildFixture(context: ReturnType<typeof resolveApplicationContext>) {
  const checkoutEnabled = process.env.PROMOTION_STRIPE_SANDBOX_CHECKOUT_RECOVERY === "1";
  if (checkoutEnabled && (process.env.PROMOTION_STRIPE_SANDBOX_OPT_IN !== "1"
    || process.env.CLOUDFLARE_VITE_FORCE_LOCAL !== "true" || process.env.PROMOTION_STRIPE_SANDBOX_RENEWAL === "1")) {
    throw new Error("sandbox_checkout_local_build_required");
  }
  return checkoutEnabled ? await loadCheckoutExecutionFixture({ projectRoot: context.hostRoot,
    authorityPath: process.env.PROMOTION_CHECKOUT_AUTHORITY_FILE ?? "",
    runId: process.env.PROMOTION_STRIPE_SANDBOX_RUN_ID ?? "" }) : null;
}

async function loadRenewalBuildFixture(context: ReturnType<typeof resolveApplicationContext>) {
  const renewalEnabled = process.env.PROMOTION_STRIPE_SANDBOX_RENEWAL === "1";
  if (renewalEnabled && (process.env.PROMOTION_STRIPE_SANDBOX_OPT_IN !== "1"
    || process.env.CLOUDFLARE_VITE_FORCE_LOCAL !== "true")) {
    throw new Error("sandbox_renewal_local_build_required");
  }
  return renewalEnabled ? await loadSandboxRenewalFixture({ projectRoot: context.hostRoot,
    authorityPath: process.env.PROMOTION_STRIPE_SANDBOX_RENEWAL_AUTHORITY ?? "",
    runId: process.env.PROMOTION_STRIPE_SANDBOX_RUN_ID ?? "",
    accountId: process.env.PROMOTION_STRIPE_SANDBOX_EXPECTED_ACCOUNT ?? "" }) : null;
}
