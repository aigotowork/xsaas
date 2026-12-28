# Host source boundary

[proxy.ts](proxy.ts) adapts the shared locale-routing decision to Next/Vinext request headers and rewrites. The application serves its explicit default locale without URL locale prefixes.

[app](app/README.md) owns the native route tree and canonical UI stylesheet import. The [Host entry](../README.md) owns Worker/build/resource configuration; public article business reads come from [server](../../server/README.md).
