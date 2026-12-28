# Fieldnotes locale selection

[config.ts](config.ts) defines English, Spanish, the Spanish default and the app's locale cookie. [client-scopes.ts](client-scopes.ts) selects the namespaces for the Host, Product and Admin entries. The [Host proxy](../../host/src/proxy.ts) applies shared locale routing; [messages](../../messages/README.md) owns authored text.
