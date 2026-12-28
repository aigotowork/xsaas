# Locale and message scope inputs

[config.ts](config.ts) declares one English locale, its native locale descriptors and the app-specific cookie/header policy using the shared pure locale helper. Localized-prefix routing is disabled explicitly.

[client-scopes.ts](client-scopes.ts) declares root/product/preview provider entry paths and their Example, Errors and Validation namespaces. Paths are relative to the selected app root and consumed by shared translation-usage analysis.

Copy lives in [messages](../../messages/README.md); tooling derives app-local descriptors, catalog types and resource loaders. See [configuration](../README.md) for product inputs or [Host routing](../../host/src/README.md) for the framework adapter.
