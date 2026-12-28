# Fieldnotes server assembly

This directory binds shared Identity, local transactional Email and Workspaces to Fieldnotes' own data and private operations. The [Host](../host/README.md) consumes this HTTP graph; generated clients and Actions consume its selected contracts.

| Entry | Responsibility |
| --- | --- |
| [contracts.ts](contracts.ts), [http.ts](http.ts) | Operation selection and actual HTTP/RPC mounting |
| [auth.ts](auth.ts), [email.ts](email.ts), [verification.ts](verification.ts) | Native password identity, durable local mail and proof redemption |
| [action-context.ts](action-context.ts), [request-locale.ts](request-locale.ts) | Framework invocation facts and stored locale preference |
| [workspace-context.ts](workspace-context.ts), [staff.ts](staff.ts) | Live access ports and staff account-list router |
| [Notes](notes/README.md) | Personal Notes use cases and persistence |
| [package.json](package.json), [tsconfig.json](tsconfig.json) | Workspace dependencies and compiler inputs |
