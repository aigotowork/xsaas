# Library client entry

The client composes ProductApp with Lumen's member workspace library and password login. A separate public preview preserves anonymous publication access. Generated native browser operations supply server data; this directory owns browser routing and local drafts. Shared identity/read interfaces and generation remain required integration inputs.

| Path | Responsibility |
| --- | --- |
| [src](src/README.md) | Canonical member app, saved article editing/recovery and anonymous preview |
| [dev](dev/README.md) | Standalone bootstrap with locale messages |
| [vite.config.ts](vite.config.ts) | Explicit app aliases, isolated outputs and native host proxies |
| [index.html](index.html) | Standalone browser root |
| [package.json](package.json), [tsconfig.json](tsconfig.json) | Workspace dependencies and selected compilation |

The [Host](../host/README.md) renders the identical app export for production dashboard routes. See the [application guide](../README.md) for selected commands and trust boundaries.
