# Lumen application inputs

This directory supplies selected product identity, capability choices and deployment scalars to shared native policies. Authored file content, native password/session identity, Team selection/bootstrap and staff Admin are selected in [server composition](../server/README.md); CMS and Billing remain disabled. Identity uses application-owned cookies, an explicit secret and finite trusted origins. Selection source does not establish runtime acceptance.

| Path | Responsibility |
| --- | --- |
| [constants.ts](constants.ts), [site.ts](site.ts) | Explicit identity and selected deployment/development origin |
| [constants](constants/README.md) | Selected routes, workspace policy and preparation budgets |
| [i18n](i18n/README.md) | Served locale, cookie identity and provider message scopes |
| [features](features/README.md), [contracts.ts](contracts.ts) | Canonical configuration/feature type projections |
| [source.ts](source.ts), [server.ts](server.ts) | Read actual deployment scalars and resolve one request-scoped configuration snapshot |
| [definitions.ts](definitions.ts), [resolve.ts](resolve.ts) | Reexport canonical shared definitions, validation and diagnostics |
| [content-sources.ts](content-sources.ts) | Select the native authored guide source |
| [cms.ts](cms.ts), [cms-collections.ts](cms-collections.ts), [seo.ts](seo.ts) | Explicit disabled CMS and indexing choices |

Consumers are the [Host](../host/README.md), [server composition](../server/README.md), [browser entries](../client/README.md) and selected build tooling. The [application manifest](../package.json) owns target/port/history metadata; no input falls back to another product.
