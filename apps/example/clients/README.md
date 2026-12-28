# Generated API consumers

[client.config.json](client.config.json) owns this application's package, CLI command and environment-prefix identities. The selected [native server graph](../server/contracts.ts) drives public and admin consumers through shared tooling.

| Directory | Derived consumer |
| --- | --- |
| [sdk](sdk/README.md) | Public typed SDK for the selected articles operation |
| [cli](cli/README.md) | Public CLI using that SDK |
| [admin-sdk](admin-sdk/README.md) | Explicitly empty selected admin SDK surface |
| [admin-cli](admin-cli/README.md) | CLI shell for that empty admin surface |

These child sources/manifests/documents are generator outputs. Change the contract or client identity input, then use [selected generation/build commands](../../../packages/tooling/src/application/README.md); release artifacts belong under the app's `.build/clients`.
