# Starter API consumers

[client.config.json](client.config.json) owns public/admin package names, commands, OAuth defaults and environment prefixes. Shared tooling derives these consumers from Starter's canonical selected contracts.

| Directory | Derived consumer |
| --- | --- |
| [sdk](sdk/README.md) | Public typed API SDK |
| [cli](cli/README.md) | Public CLI and generated command reference |
| [admin-sdk](admin-sdk/README.md) | Separate staff API SDK |
| [admin-cli](admin-cli/README.md) | Separate staff CLI and command reference |

Child source, package manifests and consumer documents are generated. Modify native contracts or `client.config.json`, then use [selected generation/build commands](../../../packages/tooling/src/application/README.md). Public and staff operations remain distinct graphs; packaging writes disposable app-local release outputs.
