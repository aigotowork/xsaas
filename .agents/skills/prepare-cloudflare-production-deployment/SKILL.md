---
name: prepare-cloudflare-production-deployment
description: Source-of-truth runbook for preparing this Vinext Cloudflare Workers SaaS template for production deployment. Use when setting up or auditing Cloudflare MCP resources, wrangler.jsonc bindings, Worker secrets, Turnstile, Email Sending, GitHub Actions secrets/variables, or GitHub CLI deployment wiring for this repository.
---

# Prepare Cloudflare Production

## Overview

Use this skill as the source of truth for production deployment. Cloudflare MCP must be used for Cloudflare account/resource discovery, verification, and supported mutations before using Wrangler, raw API calls, dashboard instructions, or assumptions. Use `gh` for GitHub repository secrets/variables; edit repo files directly for project branding, `<hostRoot>/wrangler.jsonc`, and workflow changes.

Never print secret values. Ask for missing secret values instead of inventing placeholders, and confirm before creating paid, destructive, or externally visible resources.

## Application target

Select the application explicitly from the task/session before reading deployment inputs. Use `resolveApplicationContext({ app })` from `packages/tooling/src/application/context.mjs`; missing selection is an error, not a starter fallback. In this runbook `<appRoot>` and `<hostRoot>` mean that context's absolute app and host roots. GitHub workflows remain at the repository root. Carry the same application identity through resource discovery, environment files, generated types, build outputs and deployment locks. A scoped workspace package name is not the Worker deployment name.

Use `pnpm app --app <id> cf-typegen` for the selected application. Root convenience commands explicitly select starter and must not be used for another product.

Read [the production guide](../../../docs/getting-started/production.md) and inspect the selected native release plan before proposing remote changes:

```bash
node packages/tooling/src/application/run.mjs --app <id> -- node packages/tooling/src/operations/release-command.mjs plan
```

| Decision | Actual source |
| --- | --- |
| Installed storage/services | Selected Wrangler bindings; do not add R2, Queue, Email or Images to an application that does not declare them. Turnstile preparation uses its explicit `FEATURE_TURNSTILE_ENABLED`; billing preparation requires `package.json#xsaas.billingCatalog`. |
| Release target and CI namespace | Selected `release.json` and native plan. Use its `variablePrefix` for GitHub variables and the Actions token secret; never borrow Starter inputs. An absent declaration is a local application, not remote readiness. |
| Version and artifact | Actual source SHA in GitHub Actions, selected production build and fixed candidate. Local uncommitted files or E2E bytes are insufficient. Product native gates remain required; Fallow is received separately. |

Run only the provider sections selected by the actual application. Reuse target/account choices already authorized in this session. Preparation does not authorize resource creation or secret provisioning.

## Preflight

1. Read `<hostRoot>/wrangler.jsonc`, `<appRoot>/package.json`, `.github/workflows/deploy.yml`, `<appRoot>/config/constants.ts`, `packages/saas-vinext/src/utils/root-metadata.ts`, `<hostRoot>/src/app/[locale]/_components/site-navigation/footer.tsx`, `AGENTS.md`, and `<appRoot>/config/cms-collections.ts` when relevant.
2. Check GitHub auth, then complete the `MCP availability gate` before any Cloudflare mutation:

```bash
gh auth status
gh repo view --json nameWithOwner,url
```

Report the Cloudflare account id/name/email from MCP and the GitHub account/repository from `gh`; obtain confirmation if this session has not already established the target. Stop if the user says either account is wrong.

3. Confirm or remind the user about the required production customization checklist:
   - `<appRoot>/config/constants.ts` has project details.
   - Read `SITE_URL` from `<appRoot>/config/constants.ts`, derive the hostname, and check the domains/zones available in the authenticated Cloudflare account. Tell the user which matching or closest Cloudflare zone/domain was found and ask them to confirm it before proceeding. If the `SITE_URL` domain is not available in Cloudflare, stop and ask the user which Cloudflare zone/domain to use or whether they need to add the domain to Cloudflare first.
   - When the app will use Cloudflare Images, verify Images against that same production zone/hostname, not only against the account. Confirm the `SITE_URL` hostname belongs to a Cloudflare zone in the authenticated account and is proxied or attached as the Worker custom domain/route that production will use. Then verify the account-level Images API works for that account with `/accounts/{account_id}/images/v1/variants` or `/accounts/{account_id}/images/v1/stats`. If custom-domain image delivery is expected, explicitly confirm the production zone can serve Images URLs at `https://<SITE_URL_HOSTNAME>/cdn-cgi/imagedelivery/<ACCOUNT_HASH>/<IMAGE_ID>/<VARIANT_NAME>`; Cloudflare supports this only for customer domains under the same account as the Images account. If the domain is in a different account, not proxied through Cloudflare, or not the domain being deployed to, stop and ask which zone/domain should be used before proceeding.
   - Read the selected application identity, `<appRoot>/package.json#xsaas.id`, and `<hostRoot>/wrangler.jsonc#name`. Report the intended production project and Worker names, reusing any confirmation already provided in the session. Do not derive resource identity from the root package or the scoped workspace package name. If production identity/domain is still unresolved, obtain that information before editing Cloudflare resources, queue names, bindings or deployment metadata.
   - Check queue names in `<hostRoot>/wrangler.jsonc`, especially `queues.producers[].queue` and `queues.consumers[].queue`. Queue names must be renamed to match the new production project name; do not leave template queue names such as `cloudflare-workers-nextjs-saas-template-scheduler` in a production project unless the user explicitly confirms that is the real project name.
   - Email Sending must follow the `Email Sending` procedure below: use the production `SITE_URL` zone, expect `notifications.<SITE_URL_HOSTNAME>`, and get user confirmation before Cloudflare or `<hostRoot>/wrangler.jsonc` changes.
   - `AGENTS.md` has the project specification for AI coding agents.
   - `<hostRoot>/src/app/[locale]/_components/site-navigation/footer.tsx` has project links and details.
   - `<hostRoot>/src/app/globals.css` color palette has been reviewed.
   - `packages/saas-vinext/src/utils/root-metadata.ts` metadata has project details; the application’s single locale root layout reads it.
   - The `meta` titles and descriptions in every locale catalog under `<appRoot>/messages/**/*.json` (for example `Client.Landing.meta`, plus the auth, legal, and blog `meta` blocks) still default to template copy. Explicitly ask the user for the production titles and descriptions, and help them update these values in all locale catalogs, not only `en.json`.
   - `<appRoot>/config/cms-collections.ts` has been reviewed and updated if needed.

4. Collect required inputs:
   - Project name and production domain.
   - Confirmed Cloudflare account id and production zone id.
   - Sending email address, reply-to address, and sender display name.
   - GitHub repository owner/name if it differs from the current checkout.
   - Required values from `Required configuration buckets`.
5. Follow `Deployment Verification` after deployment-related file or runtime configuration changes.

## Automation Map

| Deployment task | Primary tool | Agent handling |
| --- | --- | --- |
| Confirm production customization checklist | File reads and user confirmation | Required before deployment. Remind the user about any unchecked items and update files when they provide project details. |
| Customize `<appRoot>/config/constants.ts`, `<appRoot>/package.json`, `AGENTS.md`, footer, palette, metadata, `<appRoot>/config/cms-collections.ts` | File edits | Automatable after project details are known. |
| Update `meta` titles/descriptions in `<appRoot>/messages/**/*.json` | File edits | Ask the user for production titles/descriptions, then update every locale catalog. |
| Create D1, KV, R2, or Queue resources | Cloudflare MCP | Use MCP patterns below: list by final production name, reuse exact matches, create only when approved, and write returned ids/names to `<hostRoot>/wrangler.jsonc`. Queue names must use the final project name. |
| Enable or verify Cloudflare Images | Cloudflare MCP | Verify both the account-level Images API and the production `SITE_URL` zone/domain. Billing acceptance may still require dashboard interaction. |
| Verify/onboard Email Sending and update sender config | Cloudflare MCP and file edits | Follow `Email Sending`. Verify the production-zone subdomain before file edits, and edit sender values only after user confirmation. |
| Create/update Turnstile widget | Cloudflare MCP, then dashboard if blocked | Follow the `TURNSTILE_SECRET_KEY` section: verify domains before reuse, preserve existing widget settings, and put site key/secret in the correct configuration buckets. |
| Update `<hostRoot>/wrangler.jsonc` account id, bindings, vars, and project name | File edits | Automatable. Run `pnpm app --app <id> cf-typegen` if bindings change. |
| Configure GitHub and Worker secrets/variables | `gh`, Cloudflare MCP, or `<hostRoot>/wrangler.jsonc` | Follow `Required configuration buckets`. GitHub Actions config and Worker runtime config are separate. |
| Push to `main` and deploy | Git and GitHub Actions | Automatable only after user approval for push/deploy. Use `gh run list`, `gh run watch`, and `gh run view --log-failed` to monitor. |

## Cloudflare MCP Patterns

Cloudflare MCP is not optional for Cloudflare operations. Always try it first for account/resource reads and supported writes. Wrangler, raw `curl`, and dashboard instructions are fallback paths only.

### MCP availability gate

At the start of deployment prep, before any Cloudflare mutation:

1. Confirm Cloudflare MCP tools are installed/available in the current session.
2. Confirm Cloudflare MCP can identify the authenticated Cloudflare account.
3. Report the Cloudflare account id/name/email from MCP to the user.
4. If MCP is missing, not logged in, or cannot identify the account, warn the user and pause Cloudflare resource changes. The warning must include:
   - Which MCP capability is missing or failing.
   - That Wrangler/raw API/dashboard fallback can diverge from the required MCP-audited workflow.
   - The smallest next action: install/enable Cloudflare MCP, log in to Cloudflare MCP, or explicitly approve a fallback.

Only continue with Wrangler/raw API/dashboard fallback after the user explicitly approves that fallback or MCP cannot support the needed product operation.

Use idempotent create-or-reuse behavior:

1. List existing resources by name.
2. Reuse exact matches.
3. Create only when missing and the user has approved the final names.
4. Store returned ids in `<hostRoot>/wrangler.jsonc`.

Common endpoint families to search and use:

```text
Zones/domains: /zones
D1: /accounts/{account_id}/d1/database
KV: /accounts/{account_id}/storage/kv/namespaces
R2: /accounts/{account_id}/r2/buckets
Queues: /accounts/{account_id}/queues
Turnstile: /accounts/{account_id}/challenges/widgets
Worker secrets: /accounts/{account_id}/workers/scripts/{script_name}/secrets
API tokens: /accounts/{account_id}/tokens
Email Sending: /zones/{zone_id}/email/sending/subdomains
Images: /accounts/{account_id}/images/v1
Images variants and stats: /accounts/{account_id}/images/v1/variants, /accounts/{account_id}/images/v1/stats
Images custom-domain delivery check: resolve SITE_URL hostname to a same-account zone, then verify or document delivery through https://<hostname>/cdn-cgi/imagedelivery/<ACCOUNT_HASH>/<IMAGE_ID>/<VARIANT_NAME>
Cache purge: /zones/{zone_id}/purge_cache
```

When a Cloudflare step is blocked by billing, product enablement, token permissions, DNS propagation, or account approval, report the exact blocker and give the smallest dashboard action needed.

## Secret Handling

Do not print secret values in chat, logs, diffs, or command output. Secret creation/provisioning is a user-only manual step unless the secret is returned by an explicitly approved product API flow, such as creating a new Turnstile widget. Prefer secure prompts and never invent placeholders.

### Required configuration buckets

Before pushing or deploying through GitHub Actions, explicitly tell the user which values belong in each bucket and whether they already exist:

1. **GitHub Actions secrets** are available only to the GitHub workflow. The required deploy secret is the selected plan's `variablePrefix` followed by `CLOUDFLARE_API_TOKEN`; the user must create/provide it manually and paste it into the secure `gh` prompt. Starter's declared prefix is empty; other applications use their own nonempty prefix.
2. **GitHub Actions variables** are non-secret values available to the GitHub workflow. Prefix `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_ZONE_ID` and declared build values with the same selected prefix. The native public-variable adapter removes that prefix and forwards only admitted inputs to the selected build.
3. **Worker runtime secrets** are available to the deployed Worker, not to GitHub Actions. `AUTH_SECRET` belongs to that Worker; supply additional secrets only for selected features. Runtime secret names remain unprefixed because the Worker itself is application-specific.
4. **Worker runtime variables** are non-secret values available to the deployed Worker. Put `CLOUDFLARE_ACCOUNT_ID` in `<hostRoot>/wrangler.jsonc` under `vars` (see the `CLOUDFLARE_ACCOUNT_ID` section). Prefer `vars` for other stable values such as `GOOGLE_CLIENT_ID`; otherwise use Cloudflare MCP/dashboard/API.

After setting repository configuration, verify without exposing values:

```bash
gh secret list --repo OWNER/REPO
gh variable list --repo OWNER/REPO
```

After setting Worker secrets, verify behavior by exercising the relevant feature or checking the Worker dashboard secret names. Do not attempt to read secret values back.

`CLOUDFLARE_API_TOKEN`:

1. Cloudflare API token creation is a manual user step in this workflow. Do not create, roll, retrieve, guess, or copy tokens from other products or repository history. If the selected secret already exists, inspect its name/presence and actual operation results without reading its value.
2. Send the user to `https://dash.cloudflare.com/profile/api-tokens`.
3. Tell them to click **Use template** next to **Edit Cloudflare Workers**.
4. Select permissions for the actual operation and installed resources. Worker deployment requires Workers script access; selected D1 migrations require D1 Edit; resource preparation requires the corresponding KV/R2/Queue/Images/Email/Turnstile access; a selected CDN purge requires Zone Cache Purge. Do not require AI, Vectorize or optional-service permissions merely because the template supports them.
5. Tell them to scope the token to the intended Cloudflare account and, when zone permissions are needed, the intended production zone.
6. Tell the user this token is used in two contexts:
   - GitHub Actions consumes the selected prefixed secret as `CLOUDFLARE_API_TOKEN` for deploy, D1 migrations, and selected cache purge.
   - The deployed Worker uses `CLOUDFLARE_API_TOKEN` for the admin scheduled jobs page to preview Cloudflare Queue payloads, and for the admin "Purge Cloudflare CDN Cache" action. Native Queue binding metrics do not need this token, but payload preview and the purge do. The purge needs `Zone:Cache Purge:Purge`, resolves its zone from the Workers domain of the site host, and is hidden in the panel when the token is absent.
7. After they provide the token, add it to GitHub Actions without printing it:

```bash
gh secret set "${RELEASE_PREFIX}CLOUDFLARE_API_TOKEN" --repo OWNER/REPO
```

Set `RELEASE_PREFIX` to the actual native plan's `variablePrefix` first. Paste the token only into the secure `gh` prompt. Verify the secret exists with:

```bash
gh secret list --repo OWNER/REPO
```

8. Set a separate runtime token only if that application installs the admin Queue preview or CDN purge capability; an application without those capabilities needs no runtime Cloudflare API token:

```bash
pnpm exec wrangler secret put CLOUDFLARE_API_TOKEN --config apps/<id>/host/wrangler.jsonc
```

`CLOUDFLARE_ACCOUNT_ID`:

1. Set `CLOUDFLARE_ACCOUNT_ID` as a GitHub Actions variable for deploy/migrations:

```bash
gh variable set "${RELEASE_PREFIX}CLOUDFLARE_ACCOUNT_ID" --body "$ACCOUNT_ID" --repo OWNER/REPO
```

2. Set `CLOUDFLARE_ACCOUNT_ID` in `<hostRoot>/wrangler.jsonc` under `vars`, with the same value as the top-level `account_id`. The deployed Worker needs it for these features:
   - The zone lookup in `getWorkerZoneId` (`packages/saas-cloudflare/src/providers/cloudflare-api.ts`). Without the var, the lookup fails with a `getWorkerZoneId: zone lookup failed` warning. The CMS publish then purges stored HTML only in one data center, and the admin "Purge Cloudflare CDN Cache" action is hidden. Setting `CLOUDFLARE_ZONE_ID` skips this lookup.
   - The admin scheduled jobs Queue payload preview.

   Do not set it as a Worker secret. The account id is not a secret, and a secret with the same name as a `vars` entry makes `wrangler deploy` fail. If a Worker secret `CLOUDFLARE_ACCOUNT_ID` already exists, delete it before the deploy that adds the var:

```bash
pnpm exec wrangler secret delete CLOUDFLARE_ACCOUNT_ID --config apps/<id>/host/wrangler.jsonc
```

3. After the deploy, verify the var: open the admin System page and confirm that "Purge Cloudflare CDN Cache" shows a **Run** button. Then confirm that the Worker logs have no `getWorkerZoneId: zone lookup failed` warning after a CMS publish.

`TURNSTILE_SECRET_KEY`:

1. Read the selected Wrangler's explicit `FEATURE_TURNSTILE_ENABLED` and actual authentication composition. False skips preparation; missing selection is unresolved and must not be inferred from a missing secret or application name. Confirm runtime forms and configuration agree before a deployment claim.
2. Prefer reusing an intended existing widget only when its name and allowed domains match the production hostname. Do not copy a site key from another repo or environment unless the user confirms the widget is intended for the new production hostname.
3. If Cloudflare MCP/API execution is available, use docs search before execute, then list/inspect/update widgets through `/accounts/{account_id}/challenges/widgets`. Preserve existing widget settings and domains; add the production hostname only after user confirmation because this changes an externally visible security control.

4. If Cloudflare MCP/API execution is not available or the token lacks Turnstile permissions, this is a user-only manual step. Do not keep retrying with Wrangler or unrelated APIs. Tell the user that the active Cloudflare MCP/API token needs `Turnstile Sites Write` or `Account Settings Write` to update widgets automatically; without that permission, they must add the hostname manually in the dashboard:
   - Open `https://dash.cloudflare.com/?to=/:account/turnstile`.
   - Select the existing widget by sitekey, for example `0x4AAAAAAA5QtwiAltpKMppM`, or click **Add widget** if creating a new one.
   - Go to **Settings** and **Hostname Management**.
   - Set the widget name to the project or production hostname.
   - Add the production hostname from `SITE_URL`, for example `test-nextjs-saas-template.lubomirgeorgiev.com`.
   - Preserve any existing allowed hostnames unless the user explicitly wants to remove them.
   - Use **Managed** mode unless the user requests another mode.
   - Copy the public **sitekey** and private **secret key**.
5. Set the public sitekey as a GitHub repository variable so GitHub Actions can inject it into the production build:

```bash
gh variable set "${RELEASE_PREFIX}NEXT_PUBLIC_TURNSTILE_SITE_KEY" --body "$TURNSTILE_SITE_KEY" --repo OWNER/REPO
gh variable list --repo OWNER/REPO
```

6. Set the private secret key as a Worker runtime secret. Ask the user to paste the value into the secure Wrangler prompt; never print it:

```bash
pnpm exec wrangler secret put TURNSTILE_SECRET_KEY --config apps/<id>/host/wrangler.jsonc
```

7. If a new widget was created or an existing widget secret was rotated, remind the user that any old `TURNSTILE_SECRET_KEY` stops working for that widget once rotation takes effect.

`STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, and the plan price IDs:

1. Ask the user whether team subscription billing is enabled before requiring Stripe values. Billing is active only when `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` are all set (see `isBillingEnabled()` in `<appRoot>/config/flags.ts`).
2. If enabled, read the selected application's native catalog/bindings and the Stripe setup tool's declared inputs to identify required price variables; do not assume template plan names. The Stripe tool has no side-effect-free `--help` branch. CI values use the selected GitHub prefix. Stripe resource creation requires explicit authorization; `pnpm app --app <id> stripe:setup --dry-run` previews it. The native tool reads the selected host `.env`, refuses live keys unless `--live` is passed, and setup itself prepares test resources only.
3. Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` as secrets on the selected Worker with `pnpm exec wrangler secret put NAME --config apps/<id>/host/wrangler.jsonc`. The webhook endpoint is `/api/stripe/webhook`. Do not add Stripe secret keys to GitHub Actions secrets unless the workflow explicitly syncs them into Worker secrets.

### Email Sending

1. Derive `SITE_URL_HOSTNAME` from `<appRoot>/config/constants.ts` and the expected sending subdomain `notifications.<SITE_URL_HOSTNAME>`.
2. Use Cloudflare MCP on the **production** zone id for `SITE_URL_HOSTNAME` to list `/zones/{zone_id}/email/sending/subdomains`. Confirm `notifications.<SITE_URL_HOSTNAME>` exists and is enabled. Do not assume a subdomain on a different zone (for example the template's old domain) satisfies production requirements.
3. Read current `<hostRoot>/wrangler.jsonc` email settings: `vars.EMAIL_FROM`, `vars.EMAIL_FROM_NAME`, `vars.EMAIL_REPLY_TO`, and `send_email[].allowed_sender_addresses`.
4. **Ask the user to confirm** the intended production email settings before any mutation. Present:
   - Sending subdomain: suggest `notifications.<SITE_URL_HOSTNAME>` and explicitly ask the user to confirm they are ok with it.
   - From address: suggest `no-reply@notifications.<SITE_URL_HOSTNAME>` and explicitly ask the user to confirm they are ok with it.
   - From display name for `vars.EMAIL_FROM_NAME`; explicitly ask the user what production sender display name to use, even if `<hostRoot>/wrangler.jsonc` already has a value.
   - Reply-to address for `vars.EMAIL_REPLY_TO`; explicitly ask the user what production reply-to address to use, even if `<hostRoot>/wrangler.jsonc` already has a value.
   - Allowed sender addresses
   Stop if the user has not confirmed these values.
5. If the sending subdomain is missing, create it on the production zone with Cloudflare MCP (`POST /zones/{zone_id}/email/sending/subdomains` with `{ "name": "notifications.<SITE_URL_HOSTNAME>" }`), then use preview/fix/status endpoints until DNS is healthy.
6. After user confirmation, update `<hostRoot>/wrangler.jsonc`:
   - `vars.EMAIL_FROM`
   - `vars.EMAIL_FROM_NAME`
   - `vars.EMAIL_REPLY_TO`
   - `send_email[].allowed_sender_addresses` to include `EMAIL_FROM`
7. Run `pnpm app --app <id> cf-typegen` after `<hostRoot>/wrangler.jsonc` email var changes.

`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`:

1. Ask the user whether Google SSO is enabled before requiring Google OAuth values.
2. If enabled, instruct the user to create or select the OAuth client manually in Google Cloud Console. The agent must not invent OAuth credentials or scrape secret values from chat/logs/history.
3. Tell the user to configure the Google OAuth redirect URI for the production domain, for example `https://<SITE_URL_HOSTNAME>/api/auth/callback/google`.
4. Set `GOOGLE_CLIENT_ID` as a Worker runtime variable, preferably under `vars` in `<hostRoot>/wrangler.jsonc` for stable project config. This value is not secret, but the user should still confirm it belongs to the intended Google OAuth client.
5. Set `GOOGLE_CLIENT_SECRET` on the selected Worker with `pnpm exec wrangler secret put GOOGLE_CLIENT_SECRET --config apps/<id>/host/wrangler.jsonc`. The user must paste the secret manually into the secure Wrangler prompt; never print it in chat.

## GitHub CLI Patterns

Prefer `gh` for repository secrets/variables. Use secure prompts or stdin for secrets and keep values out of shell history and output. Apply the selected native release prefix to repository names; Worker names stay unprefixed. The workflow's native adapter forwards declared selected build inputs, so do not add per-product `NEXT_PUBLIC_*` lists to the workflow.

## Repository Edits

Apply the repo rules from `AGENTS.md`:

1. Keep Vinext commands; do not reintroduce legacy Next.js or OpenNext deploy paths.
2. Update `<hostRoot>/wrangler.jsonc`, not `<hostRoot>/worker-configuration.d.ts`; run `pnpm app --app <id> cf-typegen` after binding changes.
3. Preserve existing comments unless they are stale.
4. For form or app-specific secrets not mentioned in the README, inspect `.github/workflows/deploy.yml`, `<appRoot>/config/flags.ts`, and integrations before deciding which GitHub variables/secrets are needed.
5. Follow `Deployment Verification` when deployment-related files change and time permits.

## Deployment Verification

After configuration:

1. Coordinate the root `AGENTS.md` matrix with the integration owner. Use explicit selected-app commands. E2E builds its preview; reuse that build for its checks. Selected commands include:

```bash
pnpm app --app <id> lint
pnpm app --app <id> typecheck
pnpm app --app <id> check:vinext
```

2. If deploying through GitHub Actions, monitor the workflow:

```bash
gh run list --workflow deploy.yml --limit 5
gh run watch RUN_ID --exit-status
gh run view RUN_ID --log-failed
```

3. Confirm the selected source SHA/candidate, remote D1 migration result, Worker deployment ID, domain and installed business flow. Record optional cache purge and metrics results separately. Local preparation, a homepage response or a setup report does not establish deployment acceptance.
