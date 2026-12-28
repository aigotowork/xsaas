# Trial attempt model

Owns immutable reservation/attempt values and the pure retry identity rule shared by the
[trial service](../README.md) and [Teams Repo](../../repository/README.md).
`matchesTrialAttempt` compares user, team, setup intent, plan and interval. Provider configuration
changes do not replace the original persisted attempt inputs during recovery.

Import named values and policy from `@/lib/teams/trials/model`. This module has no database,
provider, application or request dependency.
