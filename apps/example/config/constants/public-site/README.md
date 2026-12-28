# Public route inputs

[public-routes.ts](public-routes.ts) declares the app's static home metadata namespace. [docs-routes.ts](docs-routes.ts) declares an empty indexed docs-route projection because this app explicitly disables indexing.

Authored guide serving is selected separately by [content-sources.ts](../../content-sources.ts), and its real route lives in the [Host](../../../host/README.md). The [parent policy inputs](../README.md) link the related bounded SEO settings.
