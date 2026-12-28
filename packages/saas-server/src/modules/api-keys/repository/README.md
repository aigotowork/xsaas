# API key persistence

[contracts.ts](contracts.ts) uniquely declares credential mutation, deletion and current-authority capabilities. Factories in [index.ts](index.ts) borrow the application's D1 session.

| File | Responsibility |
| --- | --- |
| [client.ts](client.ts) | Capacity-guarded issuance and scope changes with immutable audit in one batch |
| [deletion.ts](deletion.ts) | Guarded audit, revocation stamp and deletion in the original batch |
| [authority.ts](authority.ts) | Current credential facts, usage hint writes and the per-user hash index |
| [liveness.ts](liveness.ts) | Shared live/dead SQL and the raw capacity-guard execution mapping |
| [customer-scope.ts](customer-scope.ts) | Public-catalog SQL filter for customer surfaces |
| [audit.ts](audit.ts) | Mutation-batch audit statement construction |

[API key Service](../README.md) owns scope/audience/parent policy and cache cleanup after commits. The Repo returns the actual persisted creation timestamp so Service does not depend on D1 timestamp units. [Bearer composition](../../../composition/identity/api-key-principal.ts) selects current authority and background usage writes per invocation; the policy reader receives the Repo contract. Revoked rows remain in the user-hash projection until deleted so legacy cache purges retain their original coverage.
