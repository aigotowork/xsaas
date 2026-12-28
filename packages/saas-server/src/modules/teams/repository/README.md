# Teams repository

Owns tenant persistence contracts, D1 query/mapping code and conditional writes for shared teams,
memberships, invitations, trial reservations, and trusted administration reads. The Team Service
and workspace services type-import contracts; application composition creates clients with the
current D1 session.

`TeamRepo` keeps capacity-checked team creation and invitation acceptance/reactivation as semantic
operations. Their D1 batches preserve the parent graph and membership transition together, return
capacity/collision only for known outcomes, and propagate other storage failures. Shared workspace
eligibility and conditional writes use the narrow [writes entry](writes/README.md). The admin reader consumes bounded row
projections and applies workspace, role and liveness policy above this layer.

| Path | Responsibility |
| --- | --- |
| [contracts.ts](contracts.ts) | TeamRepo and team persistence records |
| [client.ts](client.ts) | Injected D1 team reads and atomic writes |
| [writes](writes/README.md) | Conditional tenant insert builders; native timestamp/result encoding lives in [d1-write](../../../../../saas-cloudflare/src/database/d1-write.ts) |
| [membership.ts](membership.ts) | SQL mapping of the shared live-membership policy |
| [contracts.ts](contracts.ts) / [admin-client.ts](admin-client.ts) | Bounded staff row reads and safe key projections |
| [trials.ts](trials.ts) | Durable trial attempt persistence and recovery reads |
| [members-query.ts](members-query.ts) / [inspection.ts](inspection.ts) | Shared role-aware member query and discovered inspection projection |

The pure rule remains in [Teams policy](../policy/README.md). Application code owns
cross-domain effects, identity and resource lifetime.
