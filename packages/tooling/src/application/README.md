---
scope: explicit application commands
status: active
owner: tooling
related: ["context.d.mts", "command.mjs", "../../../../apps/example/README.md"]
---

# Application commands

Shared application selection for commands, generators, Vite and tests. Root scripts select starter; [example](../../../../apps/example/README.md) is independent.

```sh
node packages/tooling/src/application/command.mjs --app example dev
node packages/tooling/src/application/command.mjs create my-app --from example --name "My App"
node packages/tooling/src/application/run.mjs --app example -- node path/to/tool.mjs
```

| File | Responsibility |
| --- | --- |
| [context.mjs](context.mjs), [context.d.mts](context.d.mts) | Explicit selection, absolute paths and Node/Vite/TypeScript projections |
| [command.mjs](command.mjs), [command-plan.mjs](command-plan.mjs) | Effect runner and shared pure invocation/sequence plan; discovery and deploy/D1 effects remain in the caller |
| [create-app.mjs](create-app.mjs), [create-app.test.mjs](create-app.test.mjs) | Scaffold a new application under `apps/<id>` with non-colliding ports, rewritten manifests/Wrangler/client config and root `tsconfig.json` reference |
| [command.test.mjs](command.test.mjs) | Direct routing, argument/environment and failure-order contracts with isolated process/filesystem boundaries |
| [launcher.mjs](launcher.mjs), [run.mjs](run.mjs) | Child environment, stdio, signals and exit status |
| [register.mjs](register.mjs) | Node source resolution, also inherited by nested Node/pnpm children |
| [history.mjs](history.mjs) | Current and explicit historical Git path lookup |
| Adjacent tests | Pin target rejection, aliases, child imports, resource/output isolation and history |

`resolveApplicationContext({app,root})` takes `app` then `XSAAS_APP`, never cwd; missing selection fails. Root order is `root`, `XSAAS_WORKSPACE_ROOT`, then the module's workspace. The manifest must match `xsaas.id`; symlink escapes fail. Discovery does not select an app.

`package.json#xsaas.billingCatalog` selects commercial source validation: starter `true`, example `false`. Context permits omission in sparse workspaces and rejects non-booleans. `billing:catalog:check` requires the declaration, retains baseline-argument refusal, then validates catalog/history/bindings or reports the unselected prerequisite without reading them or Git. Runtime flags and credentials do not select source. See [the command](../commands/billing-bindings-check.ts) and [catalog validation](../billing-catalog/README.md).


`package.json#xsaas.httpComposition` defaults to `"gateway"`. Set `"browser"` when the Host directly mounts only generated browser HTTP/RPC routes. The generator rejects selected public/admin domains and omits the generic gateway projections. A Host importing the generic dispatcher must keep `"gateway"`. Browser HTTP/RPC and Actions project independently.

`appAliases(context)` maps `@xsaas/app/*` to the selection and shared package names to source; TypeScript uses absolute `paths` without `baseUrl`. Node tries native resolution before workspace-relative extensionless sources, including dotted basenames, or `.js` to TypeScript. Other explicit module extensions, outside-workspace paths and `node_modules` have no fallback. Bundler contract graphs use Vite SSR in [generation](../codegen/README.md) and [release inspection](../operations/README.md). The launcher exports app/root identity, workspace PATH and the resolver through NODE_OPTIONS.

| Command after `--app <id>` | Effect |
| --- | --- |
| `dev` / `dev:host` | Prepare and start host / start an already prepared host |
| `dev:client` / `dev:admin` | Start native standalone Vite entries and host proxies |
| `generate` | Generate i18n, operation projections, OpenAPI and SDK/CLI |
| `generate:actions` | Derive Actions, cookie RPC, HTTP routes and context providers |
| `i18n:generate` / `cf-typegen` | Derive messages / Worker types; `--strict-vars=false` keeps Node build overrides valid |
| `openapi:generate` | Save public/admin JSON under `generated/openapi` |
| `generate:clients` | Generate operation projections and app-local API consumers |
| `build` / `bundle` | Supervised host compilation / internal native bundle step |
| `build:client` / `build:admin` | Compile isolated standalone outputs |
| `build:clients` / `pack:clients` | Compile/package generated consumers |
| `billing:catalog:check` | Validate selected catalog/bindings/history, or report an explicitly unselected prerequisite |
| `stripe:sandbox` / `test:subscription-renewal[:helper-import]` | Selected Sandbox operation / focused regressions |
| `stripe:checkout-recovery` / `test:checkout-recovery:{bootstrap,journey}` | [Isolated source runner / guarded target phases](../promotion/stripe-sandbox/checkout-recovery/integration/README.md) |
| `setup` / `setup:ui` | Prepare selected host deployment inputs |
| `db:generate <name>` | Generate only into owned history; borrowed history is read-only |
| `db:migrate:dev` / `db:seed` | Apply native local D1 history / seed |
| `clean` / `reset` | Remove disposable outputs/state / recreate local DB state |

Arguments pass through; child failure stops sequences. Only `test:clients` discovers inputs. Reset removes local state before migration and seeds on success; preview builds with its local origin before reading the built Worker.

Context paths are absolute; declarations own the field list. App inputs: host/client/admin, config/catalog/content/public, generated/clients and database/history. Outputs use `.build/{host,client,admin}`, caches `.cache`. Host Vite, local D1 and Drizzle share `localStateRoot` at `.cache/cloudflare`; E2E uses `.cache/e2e/wrangler-state`.

[Build readers](../build/README.md) use this context for scheduler, flags and resources. App tsconfig owns compilation/i18n augmentation; the root solution also references the independent [engineering compiler](../../../../tsconfig.engineering.json). Its real check stage removes application selection and owned resolver preloads while preserving other Node options and supervision. Starter includes shared support; example includes its reachable closure and tests. Both exclude build/cache/client-release artifacts.

[Code generation](../codegen/README.md) derives membership from selected `server/contracts.ts`; empty surfaces stay empty. [Translation tooling](../i18n/README.md) reads selected locale config/messages and excludes the review ledger. History reads try the current path then explicit former paths from manifest metadata; Git errors propagate. Selection never synthesizes commercial JSON or SQL.
