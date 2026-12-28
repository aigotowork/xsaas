# Host source

[proxy.ts](proxy.ts) applies shared locale routing using this app's signals. [app](app/README.md) owns localized documents and mounts. The [Worker entry](../worker-entrypoint.ts) selects the API graph before these routes.
