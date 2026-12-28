# Shared capability packages

Read root [AGENTS](../AGENTS.md), [workspace structure](../docs/development/structure.md), and the owning package guide. Package boundaries reflect actual execution/consumer environments. Cohesive server domains remain modules rather than a package per table/service.

| Package | Responsibility |
| --- | --- |
| saas-server | Domain services/repositories, pure contracts, HTTP/MCP and operation composition |
| saas-client / saas-admin | Pure React features, state, navigation ports and HTTP feedback |
| ui | Visual/editor primitives; receive feature values instead of reading business APIs/session |
| i18n | Pure/React translation with application-supplied locales/messages |
| saas-vinext | Routes, RSC, Actions, Next navigation/i18n/completion adapters |
| saas-cloudflare | Bindings, resources, Worker events and request/task adapters |
| tooling | Explicit application context, generation, setup, build and check support |
| cli-runtime | Node credentials, profiles, OAuth and CLI execution |

Import source through @xsaas package exports. Tooling binds @xsaas/app to the selected application's composition projection. Do not hardcode apps/starter or pull host/server implementations into browser code. Services receive narrow capabilities and never capture principal, tenant or database sessions across requests.

Keep operation declarations singular. OpenAPI, HTTP, Actions, browser clients and SDK/CLI are projections, not parallel registries. Move consumers together; do not keep forwarding files for former private paths.

Run task-scoped generation and checks per root [AGENTS](../AGENTS.md#check-scope-and-ownership). Keep native model/context and tests with their owning package.
