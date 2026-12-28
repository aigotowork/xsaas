# Native build inputs and inspection

Application Vite/Worker configurations use this directory to bind selected product inputs to native build tools. It also owns source-graph and artifact inspection; request-time domain services remain in their runtime packages.

| File family | Responsibility |
| --- | --- |
| [site-build-config.ts](site-build-config.ts), [wrangler-config.ts](wrangler-config.ts), [external-resource-metadata.ts](external-resource-metadata.ts) | Read selected environment, feature and resource metadata |
| [host-development-runtime.ts](host-development-runtime.ts) | Select native host config/state overrides inside the selected app cache; ignore overrides for build/preview |
| [public-environment.ts](public-environment.ts) and its adjacent test | Project selected Host public build inputs into standalone SPA Vite defines |
| [content](content/README.md) | Validate authored files and emit native content virtual modules |
| [openapi-document.ts](openapi-document.ts) | Generate/cache public and admin virtual documents and invalidate their actual source graph |
| [browser-asset-cache.ts](browser-asset-cache.ts) | Build the browser asset-cache worker for a release |
| [vinext-cache-config.ts](vinext-cache-config.ts) | Declare KV cache adapters and render the native virtual adapter module |
| [vite-bundle-analyzer.ts](vite-bundle-analyzer.ts) | Write chunk/source attribution for build analysis |
| [deployment-artifact.mjs](deployment-artifact.mjs) | Inspect native Worker modules, maps, assets and static startup bytes |
| [startup-import-closure.ts](startup-import-closure.ts) | Follow static value imports through selected source projections |
| [source-files.ts](source-files.ts), [module-specifiers.ts](module-specifiers.ts) | Prune source scans before descent and read native TypeScript module specifiers |
| [generated-module.ts](generated-module.ts), [config-source-inputs.mjs](config-source-inputs.mjs) | Check the exact generated ESM import syntax and share the real source-adapter bundle inputs |
| [integration-optimized-dependencies.ts](integration-optimized-dependencies.ts) and adjacent tests | Keep Workers test prebundling coherent with imported package subpaths |
| [promise-context-inputs.mjs](promise-context-inputs.mjs), [promise-context-runtime.mjs](promise-context-runtime.mjs) | Share the exact Worker bundle input with analysis and create the actual disposable workerd runtime |

Adjacent tests pin config boundaries, graph coverage, lazy startup costs and native population semantics. Read [application context](../application/README.md) before changing paths and [Worker cost guidance](../../../../docs/runtime/worker-hot-path-and-bundle-size.md) before changing an artifact or startup budget.

`withModuleSpecifierReader(read)` retains type imports and augmentations for the complete document/compiler graph. Runtime prebundling scans use `withModuleSpecifierReader({runtimeOnly: true, read})` to remove explicitly erased type syntax while retaining mixed/value imports, side effects and lazy imports. Type-only package subpaths do not require a runtime optimized entry.

Both applications' client and Admin Vite entries use `publicEnvironment({context})` in development and builds. It loads `NEXT_PUBLIC_` values from the selected `context.hostRoot` and mode, then applies defined process overrides, including empty strings. The selected pure configuration definitions supply absent public names as literal `undefined`, preserving caller fallbacks. Additional public keys must be valid ASCII identifiers. Only individual public keys become JSON literal defines; Vite retains ownership of `NODE_ENV`, and private runtime bindings stay outside this projection.

`generatedModuleSource` parses the complete final ESM, checks every import/re-export and literal lazy import against the caller's selected dependencies, rejects computed imports and unsupported loader syntax, and rechecks bytes after specifier rewrites. The source-adapter test imports that validated code; the Blog fixture writes it after selecting the compiler's native JSX runtime. This is dependency-syntax validation, not a certificate for arbitrary JavaScript effects or a selected dependency's transitive closure. Analysis must still bind the actual caller, snapshot and dependency bytes; the guard grants no source export usage or semantic Complete status by itself.

[promise-context.test.mjs](promise-context.test.mjs) 在真实 workerd 中验证优化后的共享加载归属；[Worker fixture](promise-context.worker.mjs) 消费已安装的 Vinext loaders 和应用惰性工具。测试与分析共用纯输入计划，分析不创建 runtime；原生仅在 helper 实际执行可达后激活 Worker 的测试入口及 default 消费，P 成员资格或其他 named importer 不激活该能力。测试提供的 `v8-natives.js` 是原生运行时模块，编译器不解析其 V8 专用语法；原生静态审计只对这个实际提供的 specifier 声明精确缺文件例外，见[输入边界](../../../../tools/lint/README.md#fallow-输入边界)。每个用例独立创建、释放运行时并恢复进程 flags，不改变应用构建或生产优化设置。
