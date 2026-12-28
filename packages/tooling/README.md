---
scope: workspace tooling
status: active
owner: tooling
related: ["../../docs/development/application-composition/architecture.md", "src/application/README.md"]
---

# Workspace tooling

Tooling selects an application explicitly, then supplies its input, generation, host, output and cache paths to the existing native tools. Applications own product facts; this package owns target resolution and reusable command implementation. See the [accepted architecture](../../docs/development/application-composition/architecture.md).

The [application guide](src/application/README.md) documents commands, selection precedence and output locations. Native public signatures live in [context.d.mts](src/application/context.d.mts), and [command.mjs](src/application/command.mjs) owns dispatch.

| Module | Responsibility |
| --- | --- |
| [application](src/application/README.md) | Selection, source projections, process environment, command dispatch and historical path reads |
| [codegen](src/codegen/README.md) | Canonical app graph to Actions, browser HTTP/RPC, server mounting/context, OpenAPI and SDK/CLI |
| [i18n](src/i18n/README.md) | App message discovery, ICU types, descriptors, resource loaders and review evidence |
| [build](src/build/README.md) | Native Vite/Cloudflare readers, content compilation, virtual OpenAPI modules and build/startup budgets |
| [database](src/database/README.md) | Native selected database migration generation, preserving explicit shared history |
| [setup](src/setup/README.md) | Selected host preparation, environment configuration, resource targeting and local UI |
| [commands](src/commands/README.md), [operations](src/operations/README.md), [utils](src/utils/README.md) | Task-specific commands, artifact/metrics operations and common parsers |
| [promotion](src/promotion/README.md) | Opt-in sandbox scenarios with isolated native resources and retained evidence |

Generated output belongs to `apps/<id>/generated` and `apps/<id>/clients`. Deployable output belongs to `apps/<id>/.build`; writable tool state belongs to `apps/<id>/.cache`. The root workspace provides compatibility orchestration and shared tools rather than a runtime application.
