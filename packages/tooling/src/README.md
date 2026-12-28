# Tooling implementation

Application commands and build configurations consume these reusable Node tools. Product identity and source facts come from the explicitly selected application; this package supplies execution, derivation and local inspection.

| Directory | Responsibility |
| --- | --- |
| [application](application/README.md) | Select an app, project source imports and launch native commands |
| [build](build/README.md) | Read native build inputs, compile content and inspect dependency/artifact budgets |
| [codegen](codegen/README.md) | Derive transport projections and distributable API clients |
| [i18n](i18n/README.md) | Discover catalogs, generate typed messages and maintain translation review |
| [billing-catalog](billing-catalog/README.md) | Validate commercial catalog structure and historical identities |
| [database](database/README.md) | Generate migrations against explicitly owned database history |
| [setup](setup/README.md) | Prepare selected deployment configuration through CLI or local UI |
| [commands](commands/README.md) | Product maintenance, previews and performance analysis commands |
| [operations](operations/README.md) | Deployment inspection, CI input projection, metrics recording and integration execution |
| [promotion](promotion/README.md) | Isolated opt-in Stripe sandbox scenarios |
| [utils](utils/README.md) | Shared configuration, history, environment and execution parsers |

Start at the [package guide](../README.md) for dependency direction or [application commands](application/README.md) for selection and output locations. Supervision is owned by [root checks](../../../scripts/checks/README.md).
