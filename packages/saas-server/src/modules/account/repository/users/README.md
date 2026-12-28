# Staff user directory storage

Provides bounded user lists, summaries, details, and durable role and ban facts from the selected App's D1 session. [Starter account composition](../../../../composition/identity/index.ts) supplies it to the staff account service. [Fieldnotes](../../../../../../../apps/fieldnotes/server/workspace-context.ts) selects only the list operation after checking current staff authority. These queries do not grant staff access.

| File | Responsibility |
| --- | --- |
| [index.ts](index.ts) | Public user administration factory and storage contract |
| [contracts.ts](contracts.ts) | List/detail projections, ban state read, and role write |
| [client.ts](client.ts) | D1 queries and role writes; a missing user remains absent |
