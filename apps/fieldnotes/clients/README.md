# Generated machine consumers

[client.config.json](client.config.json) names the packages derived from Fieldnotes' two empty OpenAPI surfaces. CI still builds and packs these artifacts; the staff browser RPC is separate. Change [server selection](../server/contracts.ts) or consumer configuration, then use the [launcher](../../../packages/tooling/src/application/README.md) to regenerate.

| Entry | Responsibility |
| --- | --- |
| [Public SDK](sdk/README.md), [public CLI](cli/README.md) | Public machine projection |
| [Admin SDK](admin-sdk/README.md), [Admin CLI](admin-cli/README.md) | Internal machine projection |
