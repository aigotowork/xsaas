# @xsaas/admin-cli

Private staff CLI. This package is marked `private: true` and its generated operation registry is physically separate from the public CLI. Node 22.18+ is required. [COMMANDS.md](COMMANDS.md) contains every internal operation; `xsaas-admin GROUP OPERATION --help` shows schema-derived fields offline.

Use the built executable locally, or install an authorized local tarball after building. API keys must carry the operation's internal scope, and the server still checks the account's live staff role.

For standalone use, run `pnpm build:clients` in the template checkout, then `dist/xsaas-admin-cli/xsaas-admin-cli --help` on macOS/Linux. Copy only that extensionless file to run it anywhere with Node 22.18+, including inside ESM and CommonJS projects. Commander, the generated admin SDK, operation registry and defaults are bundled; no package installation, `node_modules` or adjacent files are needed. Restore executable permission with `chmod +x xsaas-admin-cli` if needed. `node xsaas-admin-cli --help` also works, including on Windows. Profiles, credentials and caller-supplied input files remain external runtime data. The enclosing `dist/xsaas-admin-cli/` directory contains the private package manifest and documentation; run `pnpm --dir dist/xsaas-admin-cli pack --pack-destination /tmp` for an authorized local tarball. Distribute this private staff artifact only to authorized users.

```sh
xsaas-admin profiles set staff --endpoint https://api.example.com
xsaas-admin profiles use staff
export XSAAS_ADMIN_TOKEN="$(secret-manager read staff-api-key)"
xsaas-admin mail adminGetMailDiagnostics --help
xsaas-admin mail adminGetMailDiagnostics --format json
```

| Situation | Command | Effect |
| --- | --- | --- |
| Configure an endpoint | `xsaas-admin profiles set NAME --endpoint ORIGIN` | Saves ordinary profile defaults |
| Select a profile | `xsaas-admin profiles use NAME` | Changes selected profile |
| List profiles | `xsaas-admin profiles list` | Prints profile defaults, without stored credentials |
| Read operation help | `xsaas-admin GROUP OPERATION --help` | Offline command/field reference |
| Supply complex inputs | `xsaas-admin GROUP OPERATION --input-file request.json` | Sends `{path,query,body,headers,cookie}` JSON envelope |
| Supply body only | `xsaas-admin GROUP OPERATION --body-file body.json` | Sends a JSON body where declared |
| Supply an API key through stdin | `printf '%s' "$API_KEY" \| xsaas-admin --token-stdin GROUP OPERATION` | Uses one piped token for this call |

Simple fields have generated options; boolean values are `true`/`false`, numbers decode as numbers, and arrays/objects take JSON. Path/query strings are decoded literal values and are encoded once by the SDK. `--input` and `--body` accept inline JSON; file paths are relative to the current directory; `-` means stdin. Tokens and request data cannot share stdin. Duplicate field sources are rejected. Full business validation remains on the server.

Configuration precedence: package defaults < profile < `XSAAS_ADMIN_*` environment < explicit flags. The default endpoint comes from this package's generated document. Global options work before or after operation subcommands:

| Flag | Environment suffix (prefix `XSAAS_ADMIN_`) | Default |
| --- | --- | --- |
| `--config FILE` | `CONFIG` | OS user config directory / `xsaas-admin/config.json` |
| `--profile NAME` | `PROFILE` | selected profile, then `default` |
| `--endpoint ORIGIN` | `ENDPOINT` | profile endpoint, then document server origin |
| `--team ID` | `TEAM` | profile team; fills a missing teamId path parameter |
| `--format json\|text` | `FORMAT` | profile format, then `json` |
| `--timeout-seconds N` | `TIMEOUT_SECONDS` | profile timeoutSeconds, then 30; positive, <= 3600 |
| `--token-stdin` | `TOKEN` is alternate bearer credential | no persisted API key |

macOS uses `~/Library/Application Support`; Windows uses `%APPDATA%`; Linux uses `$XDG_CONFIG_HOME` or `~/.config`. `profiles set NAME` persists explicitly supplied defaults; `profiles remove NAME` removes settings. Stored credentials are bound to product/profile/endpoint, and an endpoint override never reuses a session from another origin. Environment/stdin keys are explicitly provided for the selected endpoint. Browser OAuth login is disabled in this private package; use an internal API key. Logout cannot remove a key from the caller's environment or revoke an external API key; revoke that key through authorized staff tooling.

stdout is one JSON result by default, including non-TTY use; text output is opt-in and help is plain text. Errors and diagnostics go to stderr. Service errors preserve the RFC 9457 problem code and recovery metadata. Exit codes: 0 success/help, 1 service/network failure, 2 input/config error, 3 authentication/authorization failure. No implicit prompts, login, or automatic write retries occur. Timeout/Ctrl-C does not prove an in-flight write was cancelled; inspect the resource before retrying.
