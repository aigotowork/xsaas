# @lumen-library/cli

Use `lumen-library` to call this product's API from a terminal or automation. Node 22.18+ is required. [COMMANDS.md](COMMANDS.md) is the complete generated operation reference.

```sh
pnpm add -g @lumen-library/cli
lumen-library --help
lumen-library teams listTeams --help
```

## Standalone file

In the template checkout, run `pnpm build:clients`, then run the extensionless executable directly:

```sh
dist/lumen-library-cli/lumen-library-cli --help
dist/lumen-library-cli/lumen-library-cli profiles set work --endpoint https://api.example.com
```

Copy only `dist/lumen-library-cli/lumen-library-cli` to any directory and run it as `./lumen-library-cli --help` on macOS/Linux. The file bundles Commander, the generated SDK, operation registry and product defaults. Only Node 22.18+ is required; no `node_modules`, package installation or adjacent files are needed. It works in ESM and CommonJS projects too. Restore executable permission with `chmod +x lumen-library-cli` if needed. `node lumen-library-cli --help` also works, including on Windows. Profiles, credentials and caller-supplied input files remain external runtime data.

The enclosing `dist/lumen-library-cli/` directory contains the package manifest and documentation for distribution. Run `pnpm --dir dist/lumen-library-cli pack --pack-destination /tmp` to create an installable tarball.

## Choose a command

| Situation | Command | Result/effect |
| --- | --- | --- |
| Configure an endpoint | `lumen-library profiles set work --endpoint https://api.example.com` | Saves ordinary defaults |
| Select that profile | `lumen-library profiles use work` | Changes selected profile |
| Sign in on a local workstation | `lumen-library auth login` | Browser consent using S256 PKCE; saves restricted credential file |
| Manually open the login URL on the same machine | `lumen-library auth login --no-browser` | Prints URL to stderr and waits for loopback callback |
| Inspect the credential | `lumen-library auth status` | Calls getCredential when present; never assumes account access |
| Inspect local session without network | `lumen-library auth status --offline` | Local metadata only; not proof of current server validity |
| Refresh now | `lumen-library auth refresh` | Refreshes OAuth access token; replaces rotated refresh token |
| Sign out | `lumen-library auth logout` | Removes local session and attempts remote revocation |
| Inspect every operation | `lumen-library --help` then group/operation `--help` | Works offline without config or credentials |
| Update a workspace | `lumen-library teams updateTeam --team-id TEAM_ID --name 'New name'` | Calls generated SDK updateTeam |
| Read a full request from file | `lumen-library teams updateTeam --input-file request.json` | Sends schema-shaped path/query/body envelope |

Commands use the first OpenAPI tag as the group and preserve the exact operation ID. Contract `x-cli.command` metadata can supply explicit friendly command paths. No commands are inferred by splitting operation IDs. Private packages use their own generated groups and operations; inspect their COMMANDS.md and help rather than public examples above. Browser OAuth is enabled only in the public CLI; private tooling uses an internal API key.

## API keys and JSON input

Headless/CI calls never trigger a login or prompt. Use a scope-limited API key from account/team settings:

```sh
export LUMEN_LIBRARY_ENDPOINT=https://api.example.com
export LUMEN_LIBRARY_TOKEN="$(secret-manager read api-key)"
lumen-library account getCredential --format json
printf '%s' "$API_KEY" | lumen-library --token-stdin account getCredential
```

Tokens are accepted only through the environment or stdin, never command arguments or ordinary profile config. `--token-stdin` takes precedence over environment/profile credentials and requires piped input. An explicitly supplied environment/stdin token applies to the explicitly selected endpoint; stored sessions are reused only for the same product, profile and exact endpoint origin.

Simple request fields have generated flags. Boolean flags require `true`/`false`; number/integer flags decode as numbers; arrays and objects accept JSON. Pass **decoded literal** path/query strings; the SDK percent-encodes once. Example file:

```json
{"path":{"teamId":"team-id"},"body":{"name":"New name"}}
```

`--input`/`--input-file` take the full `{path,query,body,headers,cookie}` envelope. `--body`/`--body-file` take only the JSON body. A file path is relative to the current directory; `-` reads stdin. Envelope fields, generated flags and body options cannot supply the same field twice. Credential stdin and request stdin cannot be combined. Full JSON preserves nested objects, arrays and nullable fields. Required fields and generated flag types are checked locally; full business validation remains on the server.

## Configuration

Precedence: package defaults < selected profile < `LUMEN_LIBRARY_*` environment < explicit flags. Global options are accepted before or after operation subcommands. Missing command prints help.

| Flag | Environment suffix (prefix `LUMEN_LIBRARY_`) | Profile key / default |
| --- | --- | --- |
| `--config FILE` | `CONFIG` | OS config directory / `lumen-library/config.json` |
| `--profile NAME` | `PROFILE` | selected profile, then `default` |
| `--endpoint ORIGIN` | `ENDPOINT` | `endpoint`, then generated product server origin |
| `--team ID` | `TEAM` | `team`, unset; fills only a missing teamId path input |
| `--format json\|text` | `FORMAT` | `format`, `json` |
| `--timeout-seconds N` | `TIMEOUT_SECONDS` | `timeoutSeconds`, 30; positive, maximum 3600 |
| `--credential-store file` | `CREDENTIAL_STORE` | `credentialStore`, `file` |
| login `--client-id ID` | `CLIENT_ID` | `clientId`, then package OAuth client ID, then dynamic registration |
| login `--scopes 'A B'` | `SCOPES` | package scopes; by default derived from public operation scopes |
| login `--browser` / `--no-browser` | `BROWSER` | `browser`, true; environment values are `true`/`false` |
| `--token-stdin` | `TOKEN` is the alternate credential source | no persisted API key |

macOS uses `~/Library/Application Support`; Windows uses `%APPDATA%`; Linux uses `$XDG_CONFIG_HOME` or `~/.config`. Override the full file path with `--config`. `profiles set NAME` persists explicitly supplied defaults; `profiles list`, `use NAME`, and `remove NAME` manage profiles. Logout before removing a profile to revoke its session.

Login stores tokens by default in `credentials.json` beside config with mode 0600; created directories use 0700. Environment and stdin API keys are never persisted. No OS keychain adapter is included. Use environment credentials where file storage is unsuitable. Session writes are atomic and serialized with a bounded filesystem lock so concurrent refreshes re-read the latest rotated refresh token. A crashed process can leave a `.lock` directory; the error names it for manual removal after confirming the process exited.

Default login scopes derive from the public operation metadata; the server may narrow the grant for an unverified client. Pass --scopes to request a smaller set, and inspect auth status after consent. A registered public PKCE client/CIMD identity can be configured per profile or package. Otherwise login uses the issuer's advertised dynamic registration endpoint. Loopback redirect ports are random and the listener binds only 127.0.0.1. `--no-browser` requires a browser that can reach that same machine's loopback. SSH/containers without that access should use API keys; device authorization is not implemented. External endpoints require HTTPS; HTTP is accepted only for loopback development origins. Discovery, token, and revocation endpoints must belong to the selected issuer origin.

## Results and recovery

stdout contains one JSON result per successful command by default, including in non-TTY use. Text output is opt-in. Help is plain text. Diagnostics, authorization URLs and JSON errors go to stderr. Failures retain the service's problem `code`, `detail`, field errors and recovery metadata. Exit codes: 0 success/help, 1 service/network failure, 2 input/configuration error, 3 authentication/authorization failure.

Logout reports `local` and `remote` separately; `remote: revoked` means the advertised revocation endpoint acknowledged revocation. `failed`/`unavailable` requires revocation in account settings. Environment tokens remain in the caller's environment after logout. Timeout or Ctrl-C does not prove an in-flight write was cancelled. The CLI never automatically retries writes. Re-read the relevant operation/resource before deciding to repeat an uncertain mutation.
