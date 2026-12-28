# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Multi-app scaffolding command (`pnpm app create <id>`) to bootstrap new applications with isolated workspace packages, auto-allocated ports, sanitized local Wrangler identifiers, client configs, and root `tsconfig.json` references.
- Dynamic multi-application CI matrix generator (`packages/tooling/src/operations/ci-matrix.mjs`) driven by `discoverApplications()` with a `docs-only` PR fast path and dedicated `docs-checks` job.
- Worker readiness probe (`GET`/`HEAD /_worker/ready`) verifying D1 and KV bindings with bounded timeouts and `Cache-Control: no-store`, integrated into release candidate runtime verification.
- Scheduler dead-letter queue (`<project>-scheduler-dlq`) wiring across `apps/starter/host/wrangler.jsonc`, Cloudflare setup provisioning, external resource metadata projection, build-time `max_retries` injection, and `app.scheduler.dlq_imminent` trace tagging when retries are exhausted. **Upgrade note:** existing environments must create `<project>-scheduler-dlq` (via `pnpm run setup` or `wrangler queues create`) before deploying.
- Durable D1 outbox fallback in `enqueueTeamSessionsRefresh` and `enqueueBillingCancelSubscription` when `SCHEDULER_QUEUE.send` fails transiently.
- Baseline Worker security headers (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, default `Content-Security-Policy: frame-ancestors 'none'`, and HTTPS HSTS) applied at the outer response boundary.
- Community and repository governance files: `SECURITY.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, and GitHub issue/PR templates.
- Single-page task recipes (`docs/development/task-recipes.md`), release-readiness tracker (`docs/development/release-readiness.md`), and upstream sync / rollback runbook (`docs/development/upgrading.md`).
- Multi-application uniqueness verification across identities, project names, ports, and migration histories.

### Changed
- Made `promotion`, `readReferralCandidate`, and `analytics` genuinely optional in `createAuthServer` so applications without those capabilities no longer supply no-op stubs.
- Eliminated N+1 payment-fact queries in billing entitlement lookups (`listPaidPurchases`) via batched `inArray` reads.
- Adopted PolyForm Noncommercial License 1.0.0 (`PolyForm-Noncommercial-1.0.0`) in root `LICENSE`, `package.json`, and generated API client manifests, preserving upstream MIT copyright attribution in `NOTICE`.
- Sanitized `apps/starter/host/wrangler.jsonc`, `apps/starter/config/constants.ts`, `packages/saas-vinext/src/utils/root-metadata.ts`, and docs to remove private Cloudflare/Stripe/Google resource IDs, personal emails, and domains; switched `cf-typegen` to relative paths so `worker-configuration.d.ts` no longer embeds local absolute paths.
- Removed expired XSAASR-1 migration execution locks from root and package `AGENTS.md` files and excluded `.controller/` and `.sketches/` from default search via `.ignore`.
- Added PR-scoped `concurrency` cancellation to `.github/workflows/deploy.yml` while preserving non-cancellable main/production deployments.

### Security
- Sandboxed served CMS SVG images with `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox` and `Content-Disposition: attachment`.
- Added write-path SVG markup sanitization to CMS media uploads to reject scripts, event handlers, `<foreignObject>`, and unsafe URI schemes before R2 storage.

## [0.1.0] - 2026-12-28

### Added
- Initial multi-application Cloudflare Workers SaaS foundation (`apps/starter`, `apps/example`, `apps/fieldnotes`) sharing `@xsaas/*` workspace packages.
- Contract-driven REST, OpenAPI, OAuth, MCP, generated Server Actions, browser RPC, SDK, and CLI toolchain.
