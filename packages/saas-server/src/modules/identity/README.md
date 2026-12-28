# Identity

Owns native authentication, authoritative sessions, identity facts and pure role policy. [Account](../account/README.md) owns profile/recovery operations; [Teams](../teams/README.md) owns live workspace membership and permissions. [Application composition](../../composition/identity/README.md) selects providers, request capabilities and resource lifetimes.

| Entry | Responsibility |
| --- | --- |
| [Auth](auth/README.md) | Native endpoint rules, registration, password authentication, maintenance and trusted cookie-session invocation scope |
| [Sessions](sessions/README.md) | Native session value, identity projection and injected lifecycle |
| [Repo](repository/README.md) | Live authority, owner-scoped persistence and native authentication adapter |
| [Storage](storage/README.md) | Canonical user/authentication and registration-blocklist declarations |
| [roles.ts](policy/roles.ts) | Pure identity role vocabulary |
| [Schemas](schemas/session.schema.ts) | Bounded operation inputs and safe transport projections; each schema stays with its native operation vocabulary |

Native models do not import framework session types. Cookie HTTP supplies an admitted reader for the complete provider/procedure invocation; bearer identity keeps priority and an explicit anonymous result does not fall through to framework cookies. Storage declarations select no binding and do not own application migration history.
