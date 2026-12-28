# Personal workspace repository

Owns the personal-owner persistence contract and D1 implementation. Provisioning commits the
workspace and permanent owner membership in one batch, rechecks verified/unbanned eligibility and
unique ownership in SQL, and lets the service read the winning complete graph after a known unique
collision. Other storage errors propagate.

| Path | Responsibility |
| --- | --- |
| [contracts.ts](contracts.ts) | PersonalWorkspaceRepo persistence intent |
| [client.ts](client.ts) | Injected D1 reads and atomic graph provisioning |

The application selects the request-scoped D1 session. Workspace values are owned by
[the workspace model](../model/README.md).
