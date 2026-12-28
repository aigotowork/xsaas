# Shared workspace packages

[Workspace structure](../docs/development/structure.md) owns the overall layout; [package guidance](AGENTS.md) owns dependency rules. Shared source is consumed through @xsaas package exports, with explicit selected-application inputs.

| Directory | Responsibility |
| --- | --- |
| saas-server | Domain services, repositories, pure operation contracts, HTTP and MCP |
| saas-client / saas-admin | Pure React product/admin features and HTTP state/feedback |
| ui / i18n | Visual/editor primitives and translation runtime |
| saas-vinext / saas-cloudflare | Framework and platform adapters |
| tooling | Application target resolution, code generation, setup and build support |
| cli-runtime | Shared Node CLI profiles, credentials, OAuth and commands |
| tests | API consumer and CLI toolchain regression coverage |

Product SDK/CLI sources and client.config.json now belong to [starter clients](../apps/starter/clients/). Public/admin documents, scopes and artifacts remain separate; admin clients remain private. Canonical operation declarations and templates drive generation, and generated outputs must not be hand-edited.

Generator source lives in [tooling codegen](tooling/src/codegen/); [client generation design](../docs/api/contracts-and-clients.md) and [client toolchain](../docs/api/client-toolchain.md) explain release boundaries. All generation/build/pack commands retain the selected application and isolate its output. None authorizes deployment or publication.
