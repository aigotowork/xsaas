# Project setup

首次使用先读 [初始化流程](getting-started/README.md)；逐项安装、登录、凭据与操作分工见 [服务接入教程](getting-started/services/README.md)。可视化操作运行 `pnpm app --app <id> setup:ui`；该界面复用本文描述的 CLI。


> [文档地图](README.md) · [领域入口](README.md)

Use `pnpm app --app <id> setup` to prepare an existing application's declared Cloudflare resources, optional Google sign-in, selected Stripe **test** catalog and GitHub Actions configuration. Root `pnpm run setup` / `setup:ui` explicitly select **starter**; `pnpm setup` is pnpm's own installation command.

## Select the application first

The examples below select `starter`; replace that ID for every command when working on another application. `--app` selects an existing `apps/<id>/package.json#xsaas.id`. `--project` changes that application's production/resource identity; it does not create an application or change the selected app. For a fork versus a sibling application, complete the source composition in [initialization](getting-started/README.md) first. There is no create-app command.

Setup reads and writes the selected `apps/<id>/host/.env`, `host/wrangler.jsonc`, `config/constants.ts` and `package.json#xsaas.projectName`. It preserves the workspace package name and app ID. Root `.env` is not its input file. The UI's local settings, commands, plan and exported handoff retain that same application context. Keep each product's credentials in its own ignored host file and clear inherited shell overrides when switching targets.

Bindings in the selected Wrangler configuration choose D1 (`D1_DB`), shared KV (`KV_STORE` / `OAUTH_KV`), R2 (`R2_BUCKET`), Queue (`SCHEDULER_QUEUE`), Email (`EMAIL`) and Images (`IMAGES`) preparation. Undeclared optional bindings cause no access or creation for those products. Turnstile has no binding: explicitly set `FEATURE_TURNSTILE_ENABLED=true` or `false` in the selected host configuration or private inputs. Missing/invalid choice stops before provider inspection; omission cannot prove an arbitrary application's runtime authentication mode. Starter declares true; Example declares false, matching its installed Identity mode. Billing requires `xsaas.billingCatalog=true` and its owned catalog files; otherwise setup does not load or provision a catalog, and an explicit `--stripe` is rejected before provider access.

## After you save credentials in .env

Saving `apps/<id>/host/.env` gives that application's local setup command its inputs. It does **not** update GitHub, the running Worker, or a browser build. Follow this order from the repository root:

```sh
pnpm app --app starter setup --check
pnpm app --app starter setup
pnpm app --app starter setup --check
```

The first command explains missing input and changes setup can apply. For the second, verify the application/account/domain/repository plan and enter `yes`; setup copies supported values to their destinations and reuses existing resources. The final command checks configuration again. Keep the same app and target options (`--project`, `--domain`, `--repo`) throughout. For proxy configuration, use the local settings below; an existing proxy wrapper can precede each selected command.

**Exit 2 is an incomplete-setup result, not a crash.** pnpm prints `ELIFECYCLE` for every nonzero exit. Read the preceding report: “Inputs or account fixes needed” requires your input or a provider-console change; “Setup can apply these changes” is handled by running setup without `--check`. One missing integration does not prevent setup from completing other available steps.

When configuration is prepared, review the diff and checks, then follow [production preparation](getting-started/production.md) to prepare the selected application's release declaration, plan and fixed candidate. Setup synchronization does not establish release readiness: an app without `release.json` can synchronize namespaced GitHub configuration and still has no configured remote release. `NEXT_PUBLIC_*` changes take effect in the **next build**; neither editing `.env` nor running setup rebuilds the live site. Verify the selected product's actual deployed flows afterward.

## Which value goes where

`NEXT_PUBLIC_` means the application deliberately includes that value in browser code. Keep private credentials out of variables with that prefix. Setup reads local `.env`, but copies only supported configuration to GitHub/the Worker.

| Local input | Purpose and source | Setup destination |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Private durable Cloudflare API credential from [API Tokens](https://dash.cloudflare.com/profile/api-tokens); permits deployment and enabled admin API operations. Separate from Wrangler login and S3 credentials. | Missing GitHub Actions **secret**, plus Worker runtime **secret**. Existing Actions secrets are preserved. |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_ZONE_ID` | Public account/zone identifiers. Setup discovers them from the selected domain; normally no manual input. | Wrangler vars and GitHub Actions variables. |
| `CLOUDFLARE_QUEUE_IDS` | Nonsecret account/name/ID records for queues referenced by the selected project's bindings. Setup reuses its existing queue lookup/create responses; normally no manual input. | JSON string in Wrangler vars, selected and projected at build time for admin resource identity. Rerun setup after queue changes, then rebuild; the resource directory makes no live lookup. |
| `STRIPE_SECRET_KEY` | Private `sk_test_…` secret key or suitably permitted `rk_test_…` restricted key. The server uses it to manage customers/subscriptions. | Worker runtime **secret**. |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Public `pk_test_…` **Publishable key**. Stripe.js uses it in the browser to show the payment form and confirm payment. It cannot create subscriptions on its own and cannot replace the server key. | GitHub Actions **variable**, embedded in the next browser build. |
| `STRIPE_WEBHOOK_SECRET` | Private `whsec_…` signing secret for this site's webhook endpoint. It verifies incoming Stripe events; it is neither an API key nor a publishable key. | Worker runtime **secret**. |
| `STRIPE_PRICE_*` | Public price identifiers created/reused by setup from this project's plan/add-on catalog. | Wrangler vars and GitHub Actions variables. |
| `STRIPE_PORTAL_CONFIG_ID` | Public `bpc_…` customer portal configuration, created/reused by setup. | Local `.env` and Wrangler vars; not synchronized to GitHub Actions. |
| `STRIPE_ACCOUNT_ID`, `STRIPE_MODE` | Optional, nonsecret server guards for the billing APIs: expected `acct_…` account and `test`/`live` mode. Empty values use the account selected by the server key and derive its mode. Mismatches reject billing operations. | Setup does not synchronize these. If needed on the deployed Worker, configure them in the selected host's Wrangler vars and release it. Setup still provisions test resources only. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Web OAuth client identity/private secret, imported from your downloaded JSON or entered locally. | ID in Wrangler vars; private secret in Worker secrets. |
| `FEATURE_ANALYTICS_ENABLED` | Analytics deployment switch; defaults to `false`, independently of browser consent. | Supplied values, including `false`, go to local `.env` and Wrangler vars; next deployment. |
| `GOOGLE_ANALYTICS_MEASUREMENT_ID` | Public `G-...` identity of the intended GA4 Web data stream. | Local `.env` and Wrangler vars; explicitly projected to the browser at runtime, without a GitHub/build variable. |
| `GOOGLE_ANALYTICS_PROPERTY_ID` | Optional numeric Property ID for opening reports; 1–20 digits, distinct from the Measurement ID. | Local `.env` and Wrangler vars; does not enable collection. |
| `GOOGLE_ANALYTICS_API_SECRET` | Private Measurement Protocol secret from the **same Web stream**, needed only for server delivery. | Manual Worker runtime **secret**; setup never uploads it to Worker/GitHub or verifies its deployed value. Browser-only collection is supported without it. |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Public captcha widget identity/private verification key, created/reused by setup. | Site key in GitHub Actions variables; private key in Worker secrets. |
| `SETUP_ADMIN_EMAIL`, `SETUP_ADMIN_PASSWORD` | Initial operator identity and private bootstrap password. Used only when establishing the first administrator. | Email retained locally after success; password never automatically saved, uploaded or used to reset an existing account. |

GitHub destination names use the prefix declared by the selected `release.json#githubVariablePrefix`, shared with release planning. Starter retains its empty prefix. Without a release declaration, the existing fallback is `XSAAS_<UPPERCASE_ID>_` (dashes become underscores). It prefixes Actions variables and the Actions `CLOUDFLARE_API_TOKEN` secret; local/Worker names remain canonical. A GitHub display link in `config/constants.ts` is optional: use `--repo OWNER/REPO` or `SETUP_REPO` to supply the operational repository, retained locally after apply. Setup updates an existing display link without adding an unrelated constant.

## Optional R2 S3 credentials

Cloudflare's R2 S3-compatible credentials have a separate purpose from the Cloudflare management API token:

| Local name | Meaning | Useful for |
| --- | --- | --- |
| `CLOUDFLARE_S3_ACCESS_KEY` | S3 access key ID identifying the R2 credential. | Authenticating an external S3-compatible client. |
| `CLOUDFLARE_S3_SECRET_KEY` | Private S3 signing secret. | Signing the client's object requests. |
| `CLOUDFLARE_S3_ENDPOINT` | R2 S3 API base URL, usually `https://<account-id>.r2.cloudflarestorage.com` (use Cloudflare's supplied endpoint for your jurisdiction). | Pointing AWS CLI, rclone or an SDK at R2 rather than AWS S3. |

They are useful for bulk media imports, backups, migration and direct object operations outside Workers. This template's upload/read/delete code already uses the `R2_BUCKET` Worker binding, which Cloudflare authenticates automatically. **The app and setup do not consume these three values or upload them to GitHub/Worker secrets.** You may keep them in ignored `.env` for a separately configured storage tool; the `CLOUDFLARE_S3_*` names are local conventions, so external clients still need their own configuration. No new S3 integration is needed to run this application.

An R2/S3 credential does not grant general Worker/D1/KV deployment permissions and does not enable the separate Cloudflare Images product. An optional Images API notice alone does not block setup; check that product's activation/permissions only if you need its API.

## Choose a mode

| Goal | Command | Result |
| --- | --- | --- |
| Inspect this application's current configuration | `pnpm app --app starter setup --check` | Read-only report of selected resources, configuration drift and prerequisites. |
| Prepare an application interactively | `pnpm app --app starter setup` | Prompts for the target, previews the plan, asks for confirmation, and accepts missing credentials without echoing them. |
| Apply known inputs without prompts | `pnpm app --app starter setup --yes --project my-app --domain my-app.example.com --repo owner/my-app --email owner@example.com --admin-email admin@example.com` | Creates or reuses selected resources and synchronizes configuration using existing credentials. Replace the example values; a new administrator also needs `SETUP_ADMIN_PASSWORD` supplied privately. |
| View options without credentials | `pnpm app --app starter setup --help` | Usage, defaults and exit codes; also works for an application without a billing catalog. |

Use `--language zh` or `--language es` for translated structured findings; English is the default. The wizard renders the same findings in its selected language without rerunning inspection. Manual prerequisites, automatic changes and optional notices are separate groups. Original provider diagnostics remain available in the technical-output disclosure.

### Local settings and proxy

In `pnpm app --app <id> setup:ui`, open **Environment settings / 环境变量与代理** to search, view, replace or clear supported local inputs. Saved secrets remain masked; explicitly revealing one fetches only that local value, and inherited process secrets cannot be revealed. The drawer shows the source, destinations and activation timing. Saves update the selected host's ignored `.env` only and invalidate the previous plan; inspect again before synchronizing remote configuration.

| Local input | Value and effect |
| --- | --- |
| `HTTP_PROXY` | The actual HTTP or mixed-listener URL of your proxy application, if needed |
| `HTTPS_PROXY` | Usually an `http://` listener that supports HTTPS CONNECT; use your actual port, not a SOCKS port |
| `NO_PROXY` | Comma-separated bypass hosts; loopback addresses are always included |

Lowercase aliases are supported and win within a source; process values take precedence over `.env`. Both the native CLI and wizard load private inputs before starting the Node process that performs network work. These inputs stay local and are never synchronized to GitHub or Worker secrets. After saving, use **Preparation commands → Check Google connectivity**, then inspect the full target again. A successful connectivity check does not verify OAuth credentials or callback acceptance.

The preparation panel provides fixed tool-version, account-status, GitHub/Wrangler authorization and Google connectivity actions. Selecting a command does not run it; click the explicit execution button. Login continues through the provider's browser or device authorization and returns to visible command status. Cancellation stops the local command; it does not revoke authorization already granted at the provider.

Run from the repository root with Node **24.5 or newer**, pnpm and installed dependencies. Authenticate the intended accounts:

```sh
pnpm install
pnpm exec wrangler login
gh auth login --hostname github.com
```

The domain must already belong to a zone in the authenticated Cloudflare account. Setup reports the selected account, zone, project name, repository and reply-to email before applying changes. In a terminal, type `yes` to accept the plan. Without a terminal, choose `--check` or explicitly use `--yes`.

## Credentials to prepare once

**Cloudflare:** local Wrangler login authorizes resource operations. GitHub Actions needs a separate durable API token. Create it at [API Tokens](https://dash.cloudflare.com/profile/api-tokens) using **Edit Cloudflare Workers**, then scope permissions to the selected application's declared resources. The full Starter selection uses the following; a reduced app does not need undeclared R2, Queues, Images, Email or Turnstile just to run setup:

| Scope | Permissions |
| --- | --- |
| Intended account | Workers Scripts Edit, Workers KV Storage Edit, Workers R2 Storage Edit, D1 Edit, Queues Edit, Workers AI Read/Edit, AI Gateway Edit, Vectorize Edit, Cloudflare Images Edit, Email Sending Edit, Turnstile Sites Edit, Account Settings Read |
| Production zone | Zone Read, Workers Routes Edit, Cache Purge/Purge |

Scope the token to your account and the zones where you will create projects. A suitably scoped token can serve several projects; a token restricted to one zone cannot provision a project in another. If Cloudflare requests product activation or billing acceptance, complete that dashboard step yourself.

Supply the token through setup's hidden prompt or the selected host's ignored `.env` as `CLOUDFLARE_API_TOKEN`. Setup can copy it securely to the app-scoped GitHub Actions secret and the Worker. It never generates or retrieves API tokens, and never exports Wrangler OAuth as a CI credential. An existing Actions secret is preserved; its value cannot be read or verified by setup.

**Authentication:** for an application using Identity, set `AUTH_SECRET` to a random value of at least 32 characters, generated with `openssl rand -base64 32`. Use separate local and production values and preserve each across deployments; changing it invalidates sessions. Authentication uses Better Auth at `/api/auth`. Provider callbacks have no locale prefix; successful browser sign-in follows the selected application's configured redirect.

**Google:** when the application uses this provider, pass the downloaded **web application** OAuth JSON with `--google-client /absolute/private/client.json`, or set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the selected host's `.env`. A single `client_secret_*.json` in that host directory is discovered automatically. Explicit relative paths also start at that host directory. Multiple files require an explicit choice. Keep credential files private and outside Git.

For each production domain, add these entries in [Google Auth Platform → Clients](https://console.cloud.google.com/auth/clients/), preserving existing entries:

```text
Authorized JavaScript origin: https://my-app.example.com
Authorized redirect URI:      https://my-app.example.com/api/auth/callback/google
```

Setup checks the exact redirect against Google and gives the relevant console link if it is rejected or cannot be verified. The JSON supplies application credentials; it does not grant permission to edit Google Console configuration. Without Google credentials, this integration remains optional.

For local development, register the selected host's origin and callback: Starter uses `http://localhost:4310` and `http://localhost:4310/api/auth/callback/google`; Example uses port 4410. Read `xsaas.ports.host` for a new application. `FEATURE_GOOGLE_LOGIN_ENABLED=false` disables Google sign-in. The live Google login override in admin configuration also applies to initiation and callbacks, even when credentials remain configured.

**GitHub sign-in:** create an [OAuth App](https://github.com/settings/developers), then set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`. Register `https://my-app.example.com/api/auth/callback/github` as its callback. Use a separate local OAuth App with the selected host origin (Starter: `http://localhost:4310/api/auth/callback/github`). These credentials are separate from optional repository-statistics `GITHUB_TOKEN`, CLI authentication and Actions tokens. Both OAuth fields must be present before the button appears. `FEATURE_GITHUB_LOGIN_ENABLED` supplies its default-on deployment intent; the live `githubLogin` override can pause or resume it independently.

**Optional OpenID Connect:** set all five fields below to enable one generic provider. Incomplete or invalid configuration leaves it disabled and reports missing or invalid field names in configuration diagnostics.

| Variable | Value |
| --- | --- |
| `OIDC_ISSUER_URL` | HTTPS issuer, including any tenant path; discovery uses `issuer/.well-known/openid-configuration` |
| `OIDC_CLIENT_ID` | Registered application's client ID |
| `OIDC_CLIENT_SECRET` | Matching client secret |
| `OIDC_PROVIDER_ID` | Stable lowercase identifier, starting with a letter, up to 64 letters/digits/hyphens; `google`, `github` and `credential` are reserved |
| `OIDC_PROVIDER_NAME` | Public button label, up to 100 characters |

The native `genericOAuth` plugin requests `openid profile email`. Better Auth 1.7.15 registers generic providers as social providers: register `https://my-app.example.com/api/auth/callback/<OIDC_PROVIDER_ID>` with your identity provider, and the corresponding local origin for development. Sign-in and linking use the standard social client methods. Keep the provider ID stable to preserve account associations. Public configuration exposes only the provider's ID, display name and type; issuer URLs and credentials stay on the server. This supports one deployment-configured OIDC provider, with no per-tenant discovery or provider registry. `FEATURE_OIDC_LOGIN_ENABLED` supplies its default-on deployment intent, and the live `oidcLogin` override can pause it.

Accounts are linked explicitly while authenticated through **Settings → Security**. An email match alone never links a new provider to an existing account: sign in with the existing method first, then select **Link** for the desired provider. Setup synchronizes supplied authentication settings from their typed definitions; it does not create GitHub OAuth Apps or OIDC registrations.

In `/admin/config`, a platform administrator can set each login channel to inherit/on/off with a reason and optimistic revision. Off hides its login/link controls and rejects new initiation, linking and callbacks, including callbacks from an already-started sign-in. Existing accounts, their provider associations and browser sessions remain readable; existing sessions are not revoked by the channel switch. On still requires complete valid deployment inputs. Use account/session administration when revocation is the intended outcome.

**Stripe:** only for an application declaring `xsaas.billingCatalog=true`, enter matching `STRIPE_SECRET_KEY=sk_test_…` (or an appropriately permitted `rk_test_…`) and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_…` from [test API keys](https://dashboard.stripe.com/test/apikeys), using the hidden prompt or host `.env`. This setup accepts **test keys only**. Select `--stripe` (or `SETUP_STRIPE=true`) to prepare billing, including through CLI authentication when application keys are pending. `--no-stripe` (or `SETUP_STRIPE=false`) skips Stripe even with existing settings. Without an explicit choice, configured application keys, prices, portal IDs or webhook secrets establish intent; if absent, billing is skipped even when Stripe CLI is logged in. Partial settings are incomplete. An app without the selected catalog ignores inherited Stripe settings and rejects explicit preparation.

To obtain the browser key: open the test API keys page, choose the **same account and test environment** as your server key, find **Publishable key**, copy the full `pk_test_…` value, and paste it after `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=` in that host's `.env`. If using a named Stripe sandbox, select the same one for both keys. Do not copy the server key into this field. Then run the same application's setup and `setup --check`; the next release build publishes the browser key.

When billing is configured but its durable secret key is missing, setup can prepare resources through an authorized **test-mode** `stripe login` session. It verifies the CLI account and pins catalog requests to that account in test mode. The CLI keeps its own authentication; setup never extracts or exports its OAuth credential. Billing remains **not ready** until both matching durable application keys are supplied. A valid test secret key can also prepare resources while the publishable key is pending. Explicit live or malformed application keys are refused rather than replaced with CLI authentication. Setup does not create a sandbox or generate keys.

Setup creates or reuses project-specific products, recurring prices, a customer portal configuration and the HTTPS webhook. Catalog amounts come from the selected `config/constants/plans.json` and `addons.json`. Explicitly configured legacy IDs are validated before reuse; resources belonging to another project are rejected. Existing webhook signing secrets cannot be revealed through the API: retain `STRIPE_WEBHOOK_SECRET` locally, or retrieve it from the Stripe dashboard when prompted.

## What apply changes

- Creates or reuses the named Worker and only selected resources: D1 `<project>-db`, shared KV `<project>`, R2 `<project>-media`, Queue `<project>-scheduler`, Turnstile widget and `notifications.<domain>` sending subdomain. Only already-declared `KV_STORE` / `OAUTH_KV` bindings are patched to the shared namespace; missing capabilities are not installed by setup.
- Updates the selected `host/wrangler.jsonc`, `package.json#xsaas.projectName` and supported site name/production URL declarations; an existing GitHub display link is updated when present. Preserves JSONC comments, migration history and unrelated bindings. Generates types through `pnpm app --app <id> cf-typegen` and applies that host's existing D1 migrations remotely using its explicit Wrangler configuration. It does not seed development users.
- Saves credentials and returned settings in ignored `.env` with private file permissions. Secret values go through private subprocess input, environment or provider APIs, never terminal arguments or setup diagnostics. Stripe CLI raw requests have no stdin body option, so an allowlist of public catalog fields (names, amounts, project metadata, resource IDs, portal flags and webhook URL/events) is passed as arguments. API keys, OAuth credentials and webhook signing secrets never enter those arguments.
- Creates a missing GitHub repository privately, synchronizes account/zone/public build variables, and supplies a missing Actions token when available. Synchronizes supplied Worker secrets; this changes runtime configuration on the named Worker.

Setup does not commit, push or publish application code. Review the diff and affected checks, then prepare the selected release in [production preparation](getting-started/production.md). GitHub's runner publishes the selected fixed candidate, applies deployment migrations and uses its app-scoped token; Cloudflare runs the application and bound services. A separate Cloudflare Workers Builds connection is unnecessary.

## First platform administrator

Use `--admin-email admin@example.com` or `SETUP_ADMIN_EMAIL` to select the initial platform administrator. This is independent of the notification reply-to `--email`. Interactive setup asks for this identity; a database without an administrator remains incomplete until it is supplied.

After existing D1 migrations succeed, setup checks the current account state again. For a new email it privately asks for a password twice, creates the selected operator as a verified platform administrator with a matching Better Auth credential account, and uses the application's password hashing and schema defaults. There is no default production password and no development seed account. For `--yes`, provide `SETUP_ADMIN_PASSWORD` securely in the environment or ignored local `.env`; passwords cannot be passed as CLI arguments. Prompted passwords are neither saved automatically nor forwarded to GitHub, child tools or Worker secrets.

For an existing verified, unbanned account with a password, passkey or a configured and enabled Google, GitHub or OIDC identity, setup can grant the first administrator role while preserving its credentials. Login channel eligibility reuses the application's configuration selector; this is a deployment-configuration observation and does not inspect live admin channel overrides or prove provider availability. Browser requests read the current role from D1; reload the page to reflect the granted access without signing out. Existing unverified/banned accounts or ambiguous email matches require resolution; setup does not silently verify, unban or replace credentials.

Once a platform administrator exists, bootstrap is closed. Repeated runs preserve current passwords and roles; selecting another email does not create additional administrators. Use the application's staff tooling for subsequent role changes. `--check` reports readiness without prompting, writing users or verifying a password. It cannot prove that an operator still possesses their password, Google login or passkey.

### Administrator diagnosis and recovery

The workspace reports administrator state separately from resource readiness: `ready`, `create`, `promote`, `blocked`, or `unknown`. Only `create` requests a new password. A failed or malformed D1 inspection is `unknown`; it never establishes that no administrator exists or permits a bootstrap write. Existing passwords cannot be retrieved from their hashes, and setup does not reset existing credentials.

| Diagnostic code | Next step |
| --- | --- |
| `database-unavailable` | Verify the selected Cloudflare account, D1 database and binding; review resource preparation. |
| `database-permission` | Authorize D1 access in the intended account through Wrangler login or the configured API token. |
| `schema-missing` | Review `pnpm exec wrangler d1 migrations list <database> --remote` for the selected database. Review and separately authorize applying existing migrations; the inspection does not apply them. |
| `query-transport` | Check the setup D1 adapter's batch format and bound parameters. |
| `result-shape` | Check the adapter and API response format; do not treat an unexpected response as an empty database. |
| `network` | Check connectivity, DNS, TLS, `HTTP_PROXY` / `HTTPS_PROXY` / `NO_PROXY`, and Cloudflare availability. |
| `inspection-failed` | Recheck access, schema and transport. The original generic message cannot identify which remote condition occurred. |

The workspace's **Open password recovery** link opens the configured `NEXT_PUBLIC_SITE_URL` with the application's canonical localized `/forgot-password` route (default locale has no prefix). It does not infer the deployment from a template domain or send mail itself. The application must already be deployed and have working authentication, outbound Email Sending and any enabled CAPTCHA. Submit the reset form using the existing account's verified email, then redeem the token email; the native reset flow revokes existing sessions. A generic success message protects account privacy and does not establish delivery. For social or passkey accounts, try the original enabled sign-in method first.

Confirm you control a reachable operator mailbox before relying on email recovery. `--email` / `EMAIL_REPLY_TO`, a verified sending domain and an inbound Email Routing rule do not by themselves create that mailbox or establish operator access. If the mailbox is inaccessible, the account is banned, or the original provider is unavailable, follow your established mailbox/account recovery procedures. There is no supported offline setup password-reset operation; do not replace credentials with ad hoc SQL or rerun bootstrap to recover an existing administrator.

## Configuration

Input precedence is **explicit CLI option → exported environment → selected host `.env` → existing selected application configuration**. No additional resource registry or setup configuration file is created.

When the selected project name differs from `package.json#xsaas.projectName` (fallback: app ID), setup requires a domain and defaults to a separate repository under the authenticated GitHub login unless explicitly supplied. It clears inherited Stripe resource IDs, webhook secrets and Turnstile keys before preparing selected resources. It also clears Analytics Measurement/Property IDs and the local MP secret, and sets `FEATURE_ANALYTICS_ENABLED=false` in resolved inputs, local `.env` and Wrangler vars. The reset follows Analytics definitions, including manual inputs. Existing stream/property/secret scalar entries are removed from Wrangler vars; no remote Worker secret is deleted. Setup retains reusable application API keys and Google **sign-in** credentials, which may serve several products. Same-project reruns preserve supplied Analytics configuration and keep configured legacy billing IDs eligible for validated reuse. Account/zone IDs from Wrangler vars do not constrain discovery; explicit host `.env` or shell account/zone IDs do, and must match the selected domain.

A project-name change deliberately treats **all** supplied Analytics inputs as inherited, including explicit shell or `.env` values: setup cannot prove which product owns a stream. Apply the new project's initialization first, then re-enter its own Analytics inputs and rerun setup with the now-current project name. Clear or replace inherited exported shell values before that rerun: setup cannot modify the calling shell, and exports still override `.env` on subsequent commands. `--check` only masks the old inputs in memory and describes the reset; it does not clear files or remote configuration. Persisted resets follow the existing confirmed setup write stages. Validation runs after target selection and reset, before provider resource inspection; the read-only GitHub identity lookup can precede that selection. A same-name fork is indistinguishable from a same-project rerun and therefore requires the operator to clear/reselect Analytics inputs explicitly.

| Option | Environment | Default |
| --- | --- | --- |
| `--project NAME` | `SETUP_PROJECT` | Selected `package.json#xsaas.projectName`, falling back to app ID. Must start with a letter; letters, digits and dashes; at most 53 characters. |
| `--domain HOST` | `SETUP_DOMAIN` | The single Wrangler custom domain for the same project; unset when changing project names. Accepts a hostname or HTTPS origin without a path or port. |
| `--repo OWNER/REPO` | `SETUP_REPO` | Existing selected `config/constants.ts` GitHub display link for the same project when present; otherwise authenticated login plus project name. Explicit input works without a display constant. |
| `--email ADDRESS` | `SETUP_EMAIL` | Wrangler `EMAIL_REPLY_TO`. |
| `--admin-email ADDRESS` | `SETUP_ADMIN_EMAIL` | Unset; explicit first-administrator identity, never derived from reply-to. |
| `--stripe` / `--no-stripe` | `SETUP_STRIPE` (`true` / `false`) | For a selected billing catalog, infer preparation from existing Stripe settings. Explicit false skips preparation and preserves existing credentials/resources. |
| `--google-client FILE` | `SETUP_GOOGLE_CLIENT` | The single selected host `client_secret_*.json`, otherwise unset. Relative paths start at that host directory. |

`--check`, `--yes` and `--help` are invocation controls without environment/config equivalents. `--check` and `--yes` cannot be combined. Stable runtime values remain in the selected host's `wrangler.jsonc`; credentials and local overrides belong in its `.env`. Setup-only `SETUP_*` entries are optional local overrides, not Worker bindings. An unknown app fails in the canonical launcher; invalid noninteractive project/domain/repository/email or unsupported identity declaration fails before provider inspection. For a custom identity expression outside setup's supported scalar shape, update that declaration manually before setup.

`SETUP_ADMIN_PASSWORD` is a private bootstrap input only, without an argument/config value or generated default. Existing administrator reruns do not use it to reset passwords.

### Deployment feature switches

Set these values in the selected host's ignored `.env`, Wrangler vars or shell environment. Each accepts `true` or `false`. Runtime defaults depend on the installed application composition; setup requires an explicit Turnstile preparation choice even if runtime code has a default.

| Variable | Effect of `false` |
| --- | --- |
| `FEATURE_GOOGLE_LOGIN_ENABLED` | Prevents Google sign-in, including backend initiation; existing Google credentials remain configured. |
| `FEATURE_GITHUB_LOGIN_ENABLED` | Prevents GitHub sign-in and linking; existing OAuth credentials and account associations remain configured. |
| `FEATURE_OIDC_LOGIN_ENABLED` | Prevents sign-in and linking through the single configured OIDC provider; its configuration and account associations remain present. |
| `FEATURE_TURNSTILE_ENABLED` | Disables Turnstile verification; the application's existing test-mode bypass also remains supported. |
| `FEATURE_BILLING_CHECKOUT_ENABLED` | Prevents new checkout initiation. Webhooks, settlement, renewals, cancellations and recovery continue. Billing configuration readiness remains separate from checkout availability. |

Run the same application's `setup --check`, then `setup` to persist selected switches to Wrangler vars and app-scoped GitHub variables. Review and release through the existing workflow. Saving `.env` alone does not change the deployed application. To restore a switch, explicitly set `true` and synchronize it; a blank input does not delete an existing remote value. A switch cannot install a capability absent from the application's composition. Missing credentials keep the corresponding integration unavailable even with `true`. Declared D1 operational overrides in `/admin/config` take precedence for the three login channels, Turnstile and new checkout. Analytics has its own default-off switch and Worker-only synchronization, described below.

### Analytics onboarding

Analytics collection is optional and defaults off. Follow the [Analytics setup guide](analytics/setup.md) to select an environment-specific Property and Web stream, configure consent, register the catalog's custom definitions/key events, save reports and verify actual data. Setup does not create Google resources or read Google reports.

For browser collection, supply the intended stream's `GOOGLE_ANALYTICS_MEASUREMENT_ID` and explicitly choose `FEATURE_ANALYTICS_ENABLED=true` only for the environment you intend to enable. Keep it `false` while preparing configuration; local, preview and test environments should remain off unless intentionally using a separate test Property. The optional `GOOGLE_ANALYTICS_PROPERTY_ID` opens reports and does not grant access, configure a stream or enable collection. Never substitute Google OAuth client credentials for Analytics inputs.

Inspect with the selected application's `setup --check`. The report separates the deployment switch, browser readiness, local server readiness and optional report links without printing values. Missing Measurement ID with an enabled switch is a prerequisite (exit 2); invalid supplied switches or IDs remaining after the new-project reset fail before provider resource inspection with the field name and input guidance (exit 1). A missing MP secret does **not** make browser-only setup incomplete. A supplied but invalid secret is reported as an input fix without exposing its value.

For the same project, applying the reviewed setup plan retains only the three supplied nonsecret Analytics values in `.env` and Wrangler vars. They take effect on the next reviewed GitHub Actions deployment. Explicit `false` is synchronized; blank input preserves existing values rather than deleting them. A project-name change instead clears the old IDs/local secret and explicitly persists the default-off switch as described above; configure the new stream on a subsequent same-project run. These inputs are runtime variables, with no Analytics GitHub Actions secrets/variables and no additional `NEXT_PUBLIC_*` variable. Setup does not implicitly turn collection on.

For optional server delivery, create or select an MP API secret in that **same** Web stream. After confirming the Cloudflare account and named Worker, add `GOOGLE_ANALYTICS_API_SECRET` as a **Secret** in the Worker's **Settings → Variables and Secrets** using your secure provisioning process. Keep it out of Wrangler vars, GitHub Actions, browser configuration, screenshots and logs. An ignored local `.env` value can enable local server diagnostics, but setup never uploads this secret and cannot determine whether the deployed Worker has the matching value.

The existing Analytics summary may show `state: incomplete` while `browserEnabled: true` because the optional server path has no secret. Treat browser and server readiness independently. Even `configured-to-attempt` means local configuration only; it does not prove deployed settings, matching credentials, user consent, transport acceptance or Google ingestion. Verify those external outcomes using the [Analytics onboarding guide](analytics/setup.md) and the intended test Property before production activation.

### Shared input reference and environment example

The selected `config/definitions.ts` projects native input purpose, source, requirements, sensitivity, destinations and activation timing. Setup uses that metadata for credential guidance and explicit synchronization allowlists; bindings and catalog declarations choose provider preparation. Setup does not automatically upload manual inputs such as `GOOGLE_ANALYTICS_API_SECRET`, `GITHUB_TOKEN`, `STRIPE_ACCOUNT_ID`, `STRIPE_MODE`, R2 S3 credentials, test-mode/email overrides or bootstrap passwords. New browser build variables must be declared in metadata with their synchronization destinations; an arbitrary `NEXT_PUBLIC_` prefix is insufficient. Fork-specific catalog `STRIPE_PRICE_*` names remain supported.

Generate the selected host's detailed Chinese `.env.example` reference, including price names only for its selected catalog, with:

```sh
pnpm app --app starter config:generate
pnpm app --app starter config:check
```

These commands call `node packages/tooling/src/setup/env-example.ts` with and without `--check`. Generation reads definitions and catalog names only, never `.env` or environment credential values. All active assignments remain blank; optional examples stay commented. `--check` exits 1 when the projection is stale and leaves the file unchanged. After changing definitions or catalog prices, regenerate and review the diff. Runtime binding objects such as `D1_DB`, `KV_STORE`, `R2_BUCKET` and `EMAIL` stay in Wrangler configuration.

## Results and recovery

Exit **0** means the requested inspection or preparation finished without known setup prerequisites. Cancellation before changes also exits 0. Exit **2** means prerequisites or synchronization remain; the report lists the next actions. Exit **1** means invalid input or an operation failed.

`--check` verifies setup configuration; it does not prove a deployed version, interactive Google login, successful payment or Analytics ingestion. It cannot inspect the values of existing provider secrets, including the manually provisioned MP secret. Perform those checks after deployment.

Creation and synchronization happen in stages. If interrupted or a request times out, a resource may already exist. Recheck with the same app and target, resolve prerequisites, then rerun setup; exact-name discovery and project metadata allow reuse. Successful secret results are saved as each provider completes. When selected storage/Queue bindings cannot be confirmed, setup retains successful resource results and stops before retargeting project bindings or GitHub. It does not delete resources, rotate credentials or automatically roll back completed actions. Configuration preparation, a valid release plan and a verified deployed product are separate results; continue with [production preparation](getting-started/production.md).
