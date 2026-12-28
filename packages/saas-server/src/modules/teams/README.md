# Teams

Owns shared tenant creation, live membership/roles, invitations, removal and renaming. [index.ts](index.ts) exports the native service, administration and selected-workspace capabilities; construction selects no database or identity. [Application composition](../../composition/teams/index.ts) supplies request-scoped collaborators.

| Entry | Responsibility |
| --- | --- |
| [contracts.ts](contracts.ts), [model/](model/README.md) | Native operations, required collaborators and storage-independent team values |
| [browser-read-contracts.ts](browser-read-contracts.ts) | Native management, billing, offers and API key view capabilities for admitted browser operations |
| [service.ts](service.ts) | Verified member and invitation operations |
| [administration.ts](administration.ts) | Caller-authorized rename, protected removal and role naming |
| [selection.ts](selection.ts) | Cookie-guarded workspace selection through Identity lifecycle |
| [invitations/](invitations/README.md) | Invitation acceptance rules and service helpers |
| [policy/](policy/README.md), [tokens/](tokens/README.md) | Pure membership/permission rules and invitation token handling |
| [Repo](repository/README.md) | Semantic tenant reads, atomic D1 writes and shared team SQL |
| [Storage](storage/README.md) | Canonical tenant, membership, invitation, role and trial-reservation tables |
| [subscriptions/](subscriptions/README.md), [trials/](trials/README.md) | Subscription commands, retained trial attempts and recovery |
| [tests/](tests/README.md) | Native services, selection and privacy behavior |

Live access authorizes each operation; a slug lookup and selected workspace are not authorization. Creation/acceptance retain atomic storage, and rename commits before independent best-effort effects. Services type-import Repo contracts; application composition supplies the current D1 session. Subscription/trial commands retain their distinct financial failure ordering.

Read [composition and mutation guarantees](../../../../../docs/identity/team-service.md) for invitations, effects, attribution and subscription/trial ordering; [workspace model](../../../../../docs/identity/workspaces.md) for permanent personal ownership and shared membership.
