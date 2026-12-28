# Analytics

Projects approved business facts into consented, bounded delivery; account, workspace and monetary truth remain with their business domains. The root [index.ts](index.ts) is browser-safe and exports catalogs, selectors and DTOs.

| Immediate entry | Responsibility |
| --- | --- |
| [contracts.ts](contracts.ts) | Shared event values, limits and safe types |
| [catalog/](catalog/README.md) | Event/scenario metadata and source coverage |
| [browser/](browser/README.md) | Navigation, interaction and item-reporting policy |
| [consent/](consent/README.md) | Browser preference and storage lifecycle |
| [server/](server/README.md) | Explicit service capabilities, delivery and required ports |
| [producers/](producers/README.md) | Success-only account/workspace and commerce fact projection |
| [model/](model/README.md), [policy/](policy/README.md) | Shared persisted values and pure delivery rules |
| [adapters/](adapters/README.md) | Queue and Measurement Protocol transport |

Analytics-owned D1 context and outbox queries live in [AnalyticsRepo](repository/README.md). Billing-owned commerce facts come through Billing's repository capability, composed by the application.

[Application composition](../../composition/analytics/index.ts) selects request/task dependencies and owns cookie/session attribution. Business producers receive only the needed analytics capability; queues carry record IDs. Nothing in local acceptance proves GA ingestion.

Read [service composition and retained guarantees](../../../../../docs/analytics/service-composition.md) for request attribution, storage atomicity and recovery; [architecture](../../../../../docs/analytics/architecture.md) for browser/server delivery; [domain guidance](../../../../../docs/analytics/README.md) for events and supported sources. Actual execution evidence remains in the [service architecture task](../../../../../.controller/service-architecture/tasks/analytics.md).
