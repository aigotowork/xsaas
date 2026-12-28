# API client toolchain

> [API entry](README.md) · [Source workspaces](../../packages/README.md)

The existing OpenAPI producer emits one `{public, admin}` envelope. `packages/tooling/src/codegen/generate-api-clients.mjs` reads that envelope, passes each document independently to pinned Hey API 0.99.0 with its bundled fetch client, and derives Commander bindings from the same operation metadata. Public and internal specifications, SDKs and command registries are physically separate. The internal manifests have `private: true`; neither public package imports an internal file.

| Directory | Responsibility |
| --- | --- |
| `sdk` | Public typed SDK, declarations and public OpenAPI artifact |
| `cli` | Public CLI entry, generated operation bindings and command reference |
| `admin-sdk`, `admin-cli` | Private internal equivalents; never published |
| `cli-runtime` | Shared profile, credential, PKCE, input and Commander behavior; bundled into each CLI |
| `generation` | Pinned tool dependencies and source templates for generated package files |
| `tests` | Focused generator, SDK consumer, CLI and OAuth integration checks |

`client.config.json` is the explicit package/product configuration. Set product name, package names, command names, environment prefixes, config directories and version there before generating a fork. Default endpoints derive from each document's server origin unless `endpoint` is explicitly set. Public OAuth client ID and requested scopes can be configured in `oauth`; null scopes derive the set from public operation metadata, while an explicit array overrides it. Profile/flag overrides also work. Credentials never appear in this build configuration.

## Generate and build

```sh
pnpm install
node packages/tooling/src/codegen/generate-api-clients.mjs
node packages/tooling/src/codegen/build-api-clients.mjs
pnpm run test:clients
pnpm run pack:clients
node packages/tooling/src/codegen/generate-api-clients.mjs --check
```

To reuse a previously generated artifact:

```sh
node packages/tooling/src/codegen/generate-openapi.mjs > /tmp/api-envelope.json
node packages/tooling/src/codegen/generate-api-clients.mjs --input /tmp/api-envelope.json
node packages/tooling/src/codegen/generate-api-clients.mjs --input /tmp/api-envelope.json --check
```

The existing producer remains authoritative. Never hand-edit generated SDK types, paths, operations, package manifests, READMEs or CLI registries. They regenerate from OpenAPI and the config/templates. `--check` regenerates in a temporary directory and compares all generated sources, specifications, package metadata and command references without modifying the checkout. It catches added/deleted operations and stale files. Generated source is committed; the repository's root `dist/` owns all release artifacts. No application server or network is needed for CLI help or package build after generation.

Generation uses TypeScript 5.9.3 in the `generation` workspace because Hey API's TypeScript compiler API is incompatible with the application's TypeScript 7 native-preview package. The application keeps its own compiler. Package declarations are checked with strict NodeNext resolution, and emitted relative imports have `.js` extensions for actual Node consumers. The built SDK and CLIs have no production dependencies. Each CLI bundles Commander 15.0.0, the private runtime, generated SDK, operation registry and product defaults into one extensionless executable `dist/<command>-cli/<command>-cli`; only Node 22.18+ is required. The generated manifest's `publishConfig.directory` owns the release directory and `bin` owns the executable path. The build rejects external imports other than Node built-ins.

The default release layout is:

```text
dist/
├── client/                              # Vinext static resources
├── server/                              # Vinext Worker
├── xsaas-sdk/                           # Public SDK package
├── xsaas-cli/
│   └── xsaas-cli                        # Standalone public executable
├── xsaas-admin-sdk/                     # Private staff SDK package
├── xsaas-admin-cli/
│   └── xsaas-admin-cli                  # Standalone private executable
├── design-system-workbench/
│   └── design-system.html               # Standalone offline design tool
└── storybook/                           # Static component documentation
```

Consumer directory names derive from the configured commands. Each consumer release includes its own package manifest and documentation; SDKs also include declarations and OpenAPI. Source build scripts and `publishConfig.directory` are omitted from the release manifests. A surface build cleans only its own two release directories, preserving Vinext output and the other surface. Vite disables Vinext's cleanup of the shared `dist/` root and enables cleanup per Web environment, preserving SDK/CLI releases while removing stale Web files. Web deployment artifacts explicitly include only `dist/client/` and `dist/server/`.

All selected surfaces compile under `tmp/api-clients/` before any release directory is replaced. A compiler/bundler failure preserves every previous release; a replacement failure restores directories already replaced. Staging is removed afterward; if filesystem recovery itself fails, the error identifies retained backups. This recovery handles reported build errors, not abrupt process or machine termination.

`pnpm run pack:clients` packages the existing builds into `dist/<command>-{sdk,cli}/<command>-{sdk,cli}-<version>.tgz`. It does not rebuild or publish them. `pnpm run build:release` includes this packaging step. CI uploads the two public archives as `public-api-clients` and the two private management archives as `internal-api-clients`; download and extract the CLI tarball to preserve executable permissions, or install a tarball with `pnpm add /path/to/archive.tgz`. Names and archive paths derive from generated manifests, including in renamed forks.

Consumer tests also generate a second configured brand in a disposable checkout, build all four packages, inject late SDK/CLI compilation and directory-replacement failures, then pack/install offline and call both HTTP surfaces from detached CLIs and installed SDKs. SDK declarations are checked in that external consumer. Test files run sequentially to avoid competing builds.

## Use locally without publishing

```sh
dist/xsaas-cli/xsaas-cli --help
dist/xsaas-cli/xsaas-cli profiles set local --endpoint http://localhost:3000
dist/xsaas-cli/xsaas-cli profiles use local
dist/xsaas-cli/xsaas-cli auth login
```

Copy only `dist/xsaas-cli/xsaas-cli` (or the private `dist/xsaas-admin-cli/xsaas-admin-cli`) to the destination machine. It runs independently of the checkout, `package.json` and `node_modules`, including inside ESM and CommonJS projects. On macOS/Linux, the build sets executable permission and includes a Node shebang, so `./xsaas-cli --help` runs directly. `node xsaas-cli --help` also works, including on Windows. Profiles, credentials and explicitly supplied request files are runtime data rather than bundled dependencies.

For an independent consumer, run `pnpm --dir dist/xsaas-sdk pack --pack-destination /tmp` or `pnpm --dir dist/xsaas-cli pack --pack-destination /tmp` after building, then `pnpm add /tmp/<emitted-package>.tgz` in that consumer. The SDK tarball contains its compiled JS, TypeScript declarations and its own OpenAPI document. The CLI tarball contains a bundled executable and docs, with no references back to `src`, Cloudflare, or repository files. Source workspaces also point pnpm packing at these releases through `publishConfig.directory`. See [SDK usage](../../apps/starter/clients/sdk/README.md), [CLI usage](../../apps/starter/clients/cli/README.md) and [all public commands](../../apps/starter/clients/cli/COMMANDS.md). Internal tools have their own usage and command reference under their private directory.

## Operation metadata

Each operation must have a unique valid JavaScript `operationId`. Defaults use a normalized first OpenAPI tag for the CLI group and preserve the exact operation ID as the command. A contract-owned `x-cli.command: ["teams", "update"]` selects a friendlier command; duplicate/reserved/prefix collisions fail generation. No handwritten endpoint list exists. Adding an operation to the contract and regenerating adds its typed SDK call, flags, command binding and reference row.

CLI credential loading follows each operation's generated OpenAPI security requirements. Public operations (`security: []`, or an anonymous alternative `{}`) do not load or refresh a credential. Protected operations retain the existing login/API-key flow.

Path/query/header/cookie parameters and JSON request bodies derive from OpenAPI, including local `$ref`s. Primitive body properties become options; nested inputs use JSON flags/body files/full envelopes. Path values are decoded caller inputs and encoded once by the generated SDK. Unsupported media types and external parameter references fail generation so an operation cannot silently disappear. Full server validation remains authoritative; this does not create a second handwritten schema.

No install, build or generation step deploys or publishes a package. Internal artifacts must remain private even when public packages are packed for release.
