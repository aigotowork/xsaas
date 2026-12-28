# Fieldnotes Host

Vinext renders localized documents and mounts the same Client and Admin components used in standalone dev. The Worker selects the [Fieldnotes server assembly](../server/README.md) for API requests.

| Entry | Responsibility |
| --- | --- |
| [src](src/README.md) | Document tree and locale proxy |
| [worker-entrypoint.ts](worker-entrypoint.ts) | Dispatch API and document traffic |
| [wrangler.jsonc](wrangler.jsonc), [.env.example](.env.example) | Local bindings and environment template |
| [vite.config.ts](vite.config.ts), [next.config.ts](next.config.ts) | Vinext, static assets and framework configuration |
| [package.json](package.json), [tsconfig.json](tsconfig.json) | Workspace and compiler inputs |
| [Worker types](worker-configuration.d.ts), [virtual declarations](virtual-modules.d.ts) | Binding types and OpenAPI virtual modules |
