# Keeping the Worker fast: hot path, startup, bundle

> [文档地图](../README.md) · [领域入口](README.md)

Three separate budgets. Know which one your change spends.

| Budget | What spends it | How to check |
| --- | --- | --- |
| **Startup CPU** (1 s limit, raised from 400 ms in Oct 2025) | Modules the entry reaches by *static* import — parsed and evaluated on every cold isolate | `pnpm run check:startup` |
| **Request CPU** | Work inside a handler | Read the handler |
| **Upload size** (64 MiB uncompressed, all plans; no compressed limit since Sep 2026) | The entry and every additional module selected by the generated Wrangler rules, imported or not | `node packages/tooling/src/operations/check-deployment-artifact.mjs` after the existing build |

Uploaded is not the same as evaluated. A 250 KiB chunk behind `await import()` costs upload only, and only on the route that reaches it.

**Why an `import()` is nearly free here.** The build runs `no_bundle: true` with an `ESModule` rule over `**/*.js` and `**/*.mjs`, so Wrangler uploads matching chunks as individual modules, including unreferenced ones. Its default Text, Data and Wasm rules can add other files. `Total Upload` sums those module contents and the entry, excluding server maps, metadata and the separate assets directory. That uncompressed figure is the one Cloudflare measures against the 64 MiB limit; the gzip figure next to it is informational only. There is no filesystem and no runtime fetch: `import()` resolves against modules the isolate already holds. What it actually costs is compiling and evaluating that module's top level, once per isolate. That is the whole reason moving a static import to a dynamic one shifts cost off the startup budget instead of merely relocating a download.

## Inspect the deployment artifact

Reuse an existing build; this command never builds the application or uploads to Cloudflare:

```sh
node packages/tooling/src/operations/check-deployment-artifact.mjs
node packages/tooling/src/operations/check-deployment-artifact.mjs --config dist/server/wrangler.json --output deployment-artifact.json --plan paid
```

The defaults are `dist/server/wrangler.json`, `deployment-artifact.json`, and an unknown Workers plan. This repository has no declared Workers account-plan setting; application subscription plans do not establish the Cloudflare account plan. CI therefore checks the 100,000-file universal maximum and reports both Free/Paid headroom, without claiming Free eligibility above 20,000 files. A fork with an established account selection can pass `--plan free` or `--plan paid` from that existing selection. Missing or malformed inputs fail; exit 1 also means a measured limit was exceeded. The JSON report is written when inspection completes, including any limit violations. Standard output and `GITHUB_STEP_SUMMARY` show counts, bytes, headroom and changes against the package-named last deploy row. Missing historical fields display no delta, rather than assuming zero. No percentage growth cap is imposed.

| Population | Native source and meaning | Local check |
| --- | --- | --- |
| Worker modules | Installed Wrangler `deploy --dry-run --outfile` multipart file parts, excluding `application/source-map`; includes unused rule-matched modules | 64 MiB uncompressed; gzip of the same ordered module concatenation is informational |
| Server source maps | Wrangler's actual `application/source-map` parts, after it normalizes paths and JSON; unreferenced disk maps do not count | 60 MiB encoded UTF-8 JSON; the documented 15 MiB gzip ceiling is shown alongside an informational local per-part estimate |
| Browser/CDN assets | Installed Miniflare's exported asset manifest, resolved through Wrangler; shares `.assetsignore`, negation and default `_headers` / `_redirects` exclusions | 25 MiB/file, 20,000 Free or 100,000 Paid files; total bytes reported separately |
| Static startup closure | Parsed static imports/re-exports reachable from the multipart `main_module`; follows cycles once and excludes `import()` and runtime-provided modules | Bytes and count only; startup CPU remains a separate profile |

Limits follow [Cloudflare Worker/static asset limits](https://developers.cloudflare.com/workers/platform/limits/) and [source-map limits](https://developers.cloudflare.com/workers/observability/source-maps/#limits), checked in November 2026. Encoded map bytes are the serialized JSON parts, not embedded-source bytes, base64 expansion, disk formatting or the whole multipart request. Map gzip is the sum of locally gzipped parts; Cloudflare does not document its exact server compression procedure, so this estimate and its headroom remain informational and never affect pass/fail. Passing these local checks does not establish platform acceptance, available account quotas or startup CPU compliance. Wrangler's native asset collector may reject an oversized file before a JSON report can be completed.

The tool requires generated `no_bundle` JSON configuration for module Workers and refuses custom build commands or containers. It deletes the temporary native upload body because that body contains configuration and bindings. The retained report contains sizes and source attribution, not binding values. `ANALYZE_BUNDLE=1` enables the existing analyzer during the build; its output-directory identity links rendered source groups to modules actually uploaded. Rendered source lengths are attribution, not an alternative upload total. CI retains this analysis with the existing build and reports the ten largest Worker modules, maps, assets and source groups without a hand-maintained package inventory.

Both existing CI build paths check before retaining the deployable build. The publish job checks the downloaded artifact again before deployment; all existing default and explicit test-release gates remain in force. JSON reports survive a failed size check as Actions artifacts. The successful deploy adds map, asset and static-closure fields to the existing metrics history; it does not create a second history or record failed checks as successful deploys.

## Rules

**Nothing goes on the startup path unless every request needs it.** `apps/starter/host/worker-entrypoint.ts` is imported for every request — a marketing page, a health check, an asset. It reaches the API and MCP through lazy handlers for exactly this reason:

```ts
const apiHandler = {
  fetch: async (request: Request, env: Env, ctx: ExecutionContext): Promise<Response> =>
    (await loadPublicApplication()).api.fetch(request, env, ctx),
};
```

`loadPublicApplication` lazily creates one application graph, shared by API dispatch, the gateway
and MCP; domain capabilities are acquired within each admitted request.

Do the same for anything the entry needs only on some invocations — a callback that runs only when a bearer token is present, an outbound mirror that runs on one endpoint, the `scheduled` and `queue` handlers (their own entrypoints; a fetch never needs the job graph). One `await import()` per isolate is free next to evaluating the module on every cold start.

**Watch what a static import drags in.** Importing the Hono app once pulled the Stripe billing service (211 KiB) and a user-agent parser onto the cold path. Follow the chain, not the file.

**Metadata routes are startup cost.** Pages, route handlers, and server actions are reached through `import()` in the built Worker, so their closures cost upload only. Vinext registers `sitemap.ts`, `robots.ts`, and Open Graph image metadata modules as *static* imports in the entry's route table. A body left in `sitemap.ts` put the CMS repositories and the whole Drizzle schema on every cold isolate, health checks included. Keep these files thin and `await import()` the work, as `apps/starter/host/src/app/sitemap.ts` does with `build-sitemap.ts`; `robots.ts` reads one constant and is fine as-is. An image renderer loaded dynamically still pulls its request services onto startup if the route imports their factories statically. Load both factories and renderer inside `Image`; `tools/startup-import-closure.test.ts` checks every Open Graph image route for this boundary.

**A request-scoped helper on the entry's graph drags its whole tail.** `apps/starter/host/src/proxy.ts` runs on nearly every path, so every module it reaches sits on the startup graph with it. The locale resolver reaching `getCurrentSession` statically was enough to put the session/D1 layer — the entire schema — on every cold isolate, for requests that never read a session. When a module the entry reaches only *might* need an expensive dependency, the `import()` goes at the point of need, not the top of the file.

**Precompute anything deterministic at build time.** The OpenAPI document is built by `packages/tooling/src/codegen/generate-openapi.mjs` and served as a virtual module (`tools/openapi-document.ts`), so no isolate runs the Valibot→JSON Schema conversion. If a value depends only on static schemas and build-time constants, it does not belong in a runtime memo.

**Memoize per isolate what you cannot precompute, at module scope, lazily.** For synchronous work, `let x: T | null = null; x ??= build()` — compiled schema validators in `packages/saas-server/src/runtime/mcp/index.ts` work this way, since the MCP transport is stateless and every JSON-RPC POST would otherwise recompile every tool schema. For async work, `lazyValue`/`lazyValueByKey` from `packages/saas-server/src/runtime/utils/lazy-value.ts` rather than a hand-rolled `let`/`Map`: they cache the in-flight promise so concurrent callers on a cold isolate share one evaluation, and drop it on rejection so a transient failure cannot disable a code path for the life of the isolate. Read that file's header before reaching for either — a promise that touches KV, D1, R2, or a request-scoped `fetch` must not be memoized at all, because it belongs to the request that created it.

**Serve prebuilt bytes.** A route that answers with a fixed payload should ship the serialized string, not an object it re-serializes per request — `c.json(bigObject)` is JSON.stringify on every hit. `openapi.json` returns the generated document verbatim for this reason, and the parsed form is a separate lazy export so requests that never read it skip building the objects at all.

**Route a constant answer past the app that would build itself to serve it.** The entry answers `openapi.json` from `packages/saas-server/src/runtime/http/openapi/document` directly: reaching it through the Hono app evaluated 27 modules and 332 KiB — every router and the services behind them, Stripe included — to hand back bytes that were already on disk. The app keeps its own route; that is the contract when it is mounted directly, and the integration tests exercise it there. A fast path that mirrors a route is a contract in two places, so keep the two from drifting: both answer with the same `apiDocumentResponse()` producer, both serve exactly `API_OPENAPI_SPEC_METHODS`, and every other method falls through to the API route table. An unmatched method has no operation
authentication policy and receives the API not-found response.

**Per-locale data loads per locale.** `packages/i18n/src/message-catalogs.ts` holds one `import()` per locale behind `loadCatalog`, which is `lazyValueByKey` — one entry per locale, so serving `es` never evaluates `en`'s catalog. A static catalog import is ~66 KiB evaluated on every cold isolate whether or not that language is ever served. Adding a locale adds a line there and costs the startup budget nothing.

**Never `import()` inside a per-request loop.** Hoist it to the handler.

**Merge the tiny chunks, but never across an `import()`.** One module per chunk is cheap to upload and expensive to start: the isolate loads and installs each one. The build once shipped 750 modules, and 578 of them were under 4 KiB for 9% of the bytes. `vite.config.ts` now sets a rolldown `codeSplitting` config on the `rsc` and `ssr` environments. It has two groups. The `startup` group carries the tag `$initial`, which matches only the modules the entry reaches by static import, so it merges the whole cold-start graph into one chunk. The `lazy` group takes everything else with `entriesAware: true`, which keeps the rest split by the dynamic entries that reach it. The rule is the same as above: a chunk reached only through `await import()` must stay behind `import()`. Both groups obey it, because the `$initial` tag separates the two graphs before anything merges. Do not add `entriesAwareMergeThreshold`: it folds a subgroup that only `import()` reaches into a static neighbour. That put a Vite optional-peer stub, which throws when it evaluates, on the path of every server action, and it created a chunk cycle that left `Hono` undefined at evaluation. Do not drop the `startup` group. Without it the `lazy` group merges across the boundary and the entry's closure grows from 1.0 MiB to 3.1 MiB.

Read the option shapes in `node_modules/rolldown/dist/shared/*.d.mts` before you change the groups. Two behaviors in rolldown 1.2.5 are not obvious: a `test` function is ignored (use a string or a regular expression), and a group with `tags` outranks `priority`.

To re-measure, build and then compare three numbers against the same numbers from a build with the `rolldownOptions` lines removed:

```bash
pnpm build
pnpm exec wrangler deploy --dry-run -c dist/server/wrangler.json 2>&1 | grep -E "Total Upload|Total \("
```

The module count is in the `Total (N modules)` row. For the third number, walk the static imports from `dist/server/index.js` as described below and total the bytes. Stop if the closure grows, and probe the built Worker with `pnpm preview` before you trust a lower module count: a merge that crosses an `import()` shows up only at request time.

## Browser-only dynamic components

`next/dynamic(..., { ssr: false })` in Vinext 1.3.0 suppresses rendering at runtime. Its native preload transform still leaves the loader's `import()` in the SSR graph, so Rolldown emits the browser UI and its dependencies into the Worker. Another lazy import does not remove those uploaded modules.

The [Vinext patch](../../patches/vinext@1.3.0.patch) extends that native transform rather than replacing the component or its runtime shim. For a final App Router `ssr` build, it removes only a statically unambiguous inline function loader whose options explicitly set `ssr: false`. The native loading fallback remains. Browser builds, RSC, development and plugin-rsc's server-reference scan keep the original loaders; the scan must discover server actions used inside browser-only components. Unknown hosts and opaque, computed, spread or overridden options retain their graph. Static CSS imports continue through Vite normally.

The patch is registered in the existing `pnpm-workspace.yaml` `patchedDependencies` map and applied by the locked pnpm install. Package versions and native transform signatures must be reviewed together on upgrades. [Focused fixtures](../../packages/tooling/src/build/vinext-dynamic-boundary.test.mjs) apply the patch to temporary copies, exercise the real native transform and runtime, compare emitted modules/maps, and verify browser chunks, CSS and native preload metadata without building the application.

Changes to this boundary need a combined production build and actual database explorer/editor navigation. Compare the Worker upload, startup import closure, server maps and browser assets separately; absence from a fixture graph is not a measured application byte saving. Keep same-origin hashed assets, CSP, service-worker release handling and the authenticated database BFF on their existing paths.

## Public page results

Blog and docs bodies use cached HTML. The cache stores the table of contents with the body.
The blog cache also stores the description and entry summary. Its result excludes the source
content and custom fields. Each key includes the locale and the renderer build ID.
Entry cache tags refresh these results after CMS changes.

The HTML converter uses the shared TipTap extensions and their `renderHTML` methods.
It adds heading IDs through a global attribute extension. Static code highlights replace only
CodeBlockLowlight's content slot, because its browser plugin does not run during static output.
The shared Lowlight helper also serves the standalone code component.

The alert extension and its React editor view use one DOM definition and Lucide's icon data.
TipTap converts that definition to HTML on the server and React elements in the editor.
The public article receives static HTML. It does not hydrate the TipTap editor or alert node view.
Only the admin editor attaches alert edit controls and event handlers.
CMS images use widths from `apps/starter/config/constants/images.ts`, which also configures the optimizer.
Vinext beta.9 exposes `getImageProps` as a client reference in RSC, so the HTML converter cannot call it.

Author and tag pages cache filtered post lists and return at most `BLOG_POSTS_PER_PAGE` posts.
Numbered paths preserve distinct HTML and Markdown results. `llms.txt` includes those paths; the sitemap lists page one only.
Docs page results cache compact breadcrumbs and previous/next links under navigation and redirect tags.

The API reference models and serialized site JSON-LD contain no request data. Lazy values reuse
these results within each isolate. Credential reads and locale detection still run for each request.

## Measure before and after

Build time is a separate budget from Worker startup. Vinext scans client and server references
before building RSC, browser and SSR outputs, so a large import graph costs work in several passes.
Tree shaking the final output does not recover time already spent loading and transforming modules.
Use typed public subpaths where available, as `packages/saas-server/src/runtime/utils/formatting/format-date.ts` does for date-fns locales.
For named imports whose package has no typed narrow entry, `next.config.ts` extends Vinext's
`optimizePackageImports` list. `vite.config.ts` also enables Rolldown's native
[`lazyBarrel`](https://rolldown.rs/in-depth/lazy-barrel-optimization) optimization: it skips unused
re-exports in modules declared free of side effects. Keep real side-effect imports and the server
startup/lazy chunk boundaries intact; do not mark application modules side-effect-free to force it.

`pnpm build --profile /tmp/xsaas-build` records the JavaScript CPU profile. Keep the normal build
output too: its per-environment module counts, durations and plugin timings distinguish graph
growth from generation, transformation and output costs. Compare the same environment and feature
configuration, and verify the built Worker before accepting a faster build.

The same `--profile` flag enables [build phase and dependency snapshots](../../tools/check-performance/README.md)
under `tmp/check-performance/build/`. Each environment and scan has its own ID; events preserve failures,
process resource samples and the modules/importers needed to trace dependency fanout.

Cheap and worth it for anything touching the entry, a shared service, or a dependency:

```bash
pnpm build && pnpm exec wrangler deploy --dry-run 2>&1 | grep "Total Upload"
```

For the startup budget, `pnpm run check:startup` builds the Worker, evaluates it once locally, and reports bundle size alongside the time the isolate spent active, idle, and in GC:

```
Bundle: 6326.88 KiB / gzip: 1587.13 KiB
Local startup profile:
  Profile window: 157.2 ms
  Sampled time: 150.1 ms
  Active: 25.1 ms (including 2.5 ms garbage collection)
  Idle: 125.0 ms
  Samples: 21
```

Of those, only `Active` is CPU actually burned evaluating modules, which is what the 1 s startup limit measures. But at ~25 ms the sampler collects about 20 samples at ~1.3 ms each, so run-to-run noise is larger than most single changes: a rewrite that provably removed 200 KiB from the graph read *slower* on one run. Treat `Active` as a trend over many runs, never as the before/after for one change. The run also writes `worker-startup.cpuprofile`; open it in Chrome DevTools or VS Code to see *which* module paid.

Its `Bundle:` line is wrangler bundling the built Worker itself, so it does not match `Total Upload` from a deploy. Compare each against its own history, never against the other.

**Attribute with the closure, not the clock.** Walk the static-import graph from `dist/server/index.js`, following relative `from "..."` and skipping `import(...)`, and total the bytes. It is deterministic, it moves the moment a chain changes, and each chunk's `.js.map` names the source files inside it — which is how you find *what* joined the graph. A regression there is paid by every cold request, including ones that never touch your feature.

`tools/startup-import-closure.test.ts` runs that same walk over the sources on every unit run, with no build: it declares the exact closure of each startup entry (`apps/starter/host/worker-entrypoint.ts`, `apps/starter/host/src/proxy.ts`, `sitemap.ts`, `robots.ts`) and fails on anything new. Every `await import()` above is load-bearing, and the timing numbers are too noisy to notice when one quietly turns back into a static import. Adding a module to a closure list is how a change says every cold isolate should now evaluate it — do that deliberately, not to make the test green.

Two startup leaves have separate exact dependency checks: the handler-free OAuth options under
`application/identity` and the same-origin CMS image-path predicate. They evaluate constants and
the scope catalog, with no auth, service or repository acquisition. Their exact-path exceptions
to directory bans do not cover siblings; pinned source/package closures and explicit Repo,
Drizzle and Better Auth bans reject a newly eager runtime dependency through either leaf.

## History

Every deploy appends one row to `apps/<id>/metrics/<context.projectName>-deploy-size-history.jsonl` via `packages/tooling/src/operations/record-metrics.mjs`. The selected application's explicit project identity names the history, and shared `metricsHistoryPath({context})` supplies the same path for recording, artifact comparison and reporting. Upload sizes occupy the top level, plus the startup profile above under `startup*` keys when profiling succeeded (sizes in bytes, timings in ms). CI runners are noisy — read the trend, not one row, and profile locally to find the cause.

The same row also carries a served-latency baseline under `ttfb*` keys, in ms, when `packages/tooling/src/commands/measure-ttfb.mjs` ran. That script measures the time to the first response byte for the locale redirect (`ttfbRootRedirect*`), the default-locale home (`ttfbHome*`), the docs root (`ttfbDocsRoot*`), and one docs and one blog entry it finds in `/sitemap.xml` (`ttfbDocsEntry*`, `ttfbBlogEntry*`). Each route records the first request after the deploy (`...ColdMs`) and the median of three more (`...WarmMs`), so a cold isolate is never confused with a warm one. Run it against any origin with `pnpm metrics:ttfb [url]`; a route the sitemap does not offer is skipped and records no key.

Root `pnpm metrics:report` selects starter and renders that history to `apps/starter/metrics/<context.projectName>-metrics-report.html`. Other apps use `node packages/tooling/src/application/command.mjs --app ID metrics:report`. The self-contained page includes size, per-deploy change, biggest-mover, cadence, startup, and TTFB charts. Drag across a time chart to zoom every chart to that window; hovering a point names the commit.
