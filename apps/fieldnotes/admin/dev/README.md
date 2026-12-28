# Standalone Admin entry

[main.tsx](main.tsx) selects the URL locale, loads its catalog and mounts [Admin](../src/README.md). Identity paths mount the [Client identity screens](../../client/src/README.md) with Admin as the return target. The [Vite config](../vite.config.ts) proxies API requests to Fieldnotes Host.
