# Tooling

Start with the [package guide](README.md) and the [application selection contract](src/application/README.md). Run task-scoped generation and checks per root [AGENTS](../../AGENTS.md#check-scope-and-ownership).

| Change | Canonical source / required boundary |
| --- | --- |
| Application identity, paths, aliases or local state | [context.mjs](src/application/context.mjs) and its [declarations](src/application/context.d.mts); update real selection/child-resolution tests together. Never infer starter or choose a target from cwd. |
| Child process or product command | [launcher.mjs](src/application/launcher.mjs), [command.mjs](src/application/command.mjs); retain selected environment, Node registration, exit status and signal forwarding. Root scripts are explicit compatibility callers. |
| Contract projections | [Actions generator](src/codegen/generate-server-actions.mjs), [browser projections](src/codegen/browser-bindings.mjs), [OpenAPI generator](src/codegen/generate-openapi.mjs), [SDK guide](src/codegen/api-clients/README.md); consume the selected app's canonical graph. Do not add an operation registry or edit generated consumers. |
| Translation generation or review | [i18n](src/i18n/README.md); selected config/messages are inputs, generated/i18n is output. Preserve literal ICU types and ignore the review ledger during catalog discovery. |
| Catalog history | [history.mjs](src/application/history.mjs), [catalog validation](src/billing-catalog/README.md); use current Git path followed by the explicit historical path. Missing relocated files do not prove an initial release. |
| Database generation | [database](src/database/README.md); explicit borrowed history is read-only. Preserve native migration generation and destructive-change review. |
| Build behavior and startup cost | `src/build/`; native host context supplies roots. The static import walker follows workspace projections and deliberately excludes dynamic/type-only imports. Keep startup budgets explicit. |
| Setup and private inputs | [setup](src/setup/README.md); only the selected host owns env/Wrangler inputs. Retain bounded outputs, secret redaction and native resource admission. |
| Stripe sandbox lifecycle | [sandbox](src/promotion/stripe-sandbox/README.md), [isolation](src/promotion/stripe-sandbox/isolation/README.md); runners receive isolated repository roots, generated fixture loaders receive native host roots. [Application adapter](src/promotion/stripe-sandbox/isolation/application.mjs) resolves disposable build outputs and guards their app ownership. Preserve D1 and evidence. |

Shared tooling may consume selected app ports through `@xsaas/app/*`. It must not import a concrete application's physical path or silently replace a missing app input with starter data. Source extensions and the same aliases must work in Node, Vite and selected TypeScript compilation.
