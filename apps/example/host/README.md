# Native publication Host

This Host binds the selected application to Vinext and local Cloudflare resources. Its Worker routes the app's chosen `/api/*` graph to native HTTP composition and wraps the full Vinext handler in the shared framework request boundary. Public article/preview routes remain separate from Product sign-in/member pages and the real staff Admin mount; private operations select real native identity.

| Path | Responsibility |
| --- | --- |
| [src](src/README.md) | Locale proxy, public pages and shared SPA mount facades |
| [worker-entrypoint.ts](worker-entrypoint.ts) | Explicit API/Host Worker composition |
| [vite.config.ts](vite.config.ts) | Selected aliases, content/OpenAPI plugins, Vinext outputs and Cloudflare state |
| [next.config.ts](next.config.ts) | Native framework strict-mode input |
| [wrangler.jsonc](wrangler.jsonc), [.env.example](.env.example) | App-owned local resource and deployment-scalar inputs |
| [virtual-modules.d.ts](virtual-modules.d.ts), [worker-configuration.d.ts](worker-configuration.d.ts) | Virtual document declarations and generated native bindings |
| [package.json](package.json), [tsconfig.json](tsconfig.json) | Native dependencies and selected compilation |

The [application context](../../../packages/tooling/src/application/README.md) owns ports, output roots and `.cache/cloudflare`. Business behavior is composed in [server](../server/README.md); [Product](../client/README.md) and [staff Admin](../admin/README.md) retain identical standalone/production app exports. Wrangler selects Example's independent history. Central generation, the library schema increment and [real fixtures](../tests/fixtures/README.md) remain required before accepting the private source.

Vinext's `appDir` receives `host/src`, the directory containing `app/`; it does not receive the route directory itself. This lets native app detection register RSC before build configuration consumes the route tree. Selected output and Cloudflare state paths still come from the application context.

Both native host configs use the shared [development runtime selector](../../../packages/tooling/src/build/host-development-runtime.ts). During dev, explicit config/state overrides must stay within the selected app cache after symlink resolution; build and preview retain the app defaults. This lets standalone acceptance supply its own bindings and D1 state without touching ordinary development resources.
