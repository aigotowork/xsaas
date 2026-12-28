# Cloudflare Workers Next.js SaaS Template - AI Assistant Guidelines

## entry

For multi-application composition, start at [application composition](docs/development/application-composition/README.md) and [application ownership](apps/AGENTS.md). For common task paths (API operation, page, table, module, i18n, new application), use [task recipes](docs/development/task-recipes.md).

Read [shared guidance](.agent-guides/AGENTS.md) and [local guidance](.agent-guides/local/AGENTS.md), selecting only relevant scenarios. For the current project, use [README](README.md) and the owning workspace README.

For directory ownership, tool/config locations and extension paths, read [project structure](docs/development/structure.md).

Historical execution records live in `.controller/` and scratch notes in `.sketches/`; both are excluded from default search (`.ignore`). Read them only to trace evidence for a specific decision.


For template initialization, start at [START-HERE](START-HERE.md), then select the current scenario in [the document map](docs/README.md). The [Agent initialization workflow](docs/getting-started/agent-workflow.md) coordinates preparation, existing setup, and verification.

## info

Production-ready Next.js SaaS template on Cloudflare Workers: authentication, multi-tenancy, billing, admin tools, email workflows. Stack: Next.js App Router and RSC on Vinext + Vite, TypeScript, Tailwind CSS, Shadcn UI / Base UI, Drizzle ORM, Cloudflare D1 / KV / R2 / Images, Better Auth with D1 sessions, Zustand, NUQS.

This file holds repo-specific rules only. `README.md` has setup and deployment. The reasons behind the rules are in `./docs/`. Before you work in an area, read its guide:

| Guide | Read before |
| --- | --- |
| [docs/runtime/rendering-and-navigation.md](docs/runtime/rendering-and-navigation.md) | Choosing rendering, URL state, navigation or client workspace patterns |
| [docs/admin-console/client-workspace.md](docs/admin-console/client-workspace.md) | Changing the complete Admin SPA, its feature contributions or CMS collection workspace |
| [docs/development/contract-driven-migration.md](docs/development/contract-driven-migration.md) | Migrating Actions or HTTP handlers to shared contracts, generated entrypoints, or common operation/UI pipelines |
| [docs/api/internals.md](docs/api/internals.md) | Touching `packages/saas-server/src/runtime/http/`, `packages/saas-server/src/runtime/mcp/`, the OpenAPI document, or the `/docs/api` reference UI |
| [docs/api/extending.md](docs/api/extending.md) | Adding endpoints, scopes, or tools in a fork |
| [docs/data/migrations.md](docs/data/migrations.md) | Changing `apps/<id>/db/schema.ts`, generating a migration, or merging upstream ones |
| [docs/i18n/routing.md](docs/i18n/routing.md) | Touching `packages/i18n/`, the selected application messages/config or `packages/saas-vinext/src/i18n/`, `apps/<id>/host/src/proxy.ts`, the root layout, or a route outside `app/[locale]/` |
| [docs/identity/suspension-and-blocklist.md](docs/identity/suspension-and-blocklist.md) | Touching the ban path, the registration blocklist, or a staff Stripe cancellation |
| [docs/runtime/worker-hot-path-and-bundle-size.md](docs/runtime/worker-hot-path-and-bundle-size.md) | Adding imports to the Worker entrypoint or another hot path |
| [docs/runtime/tracing.md](docs/runtime/tracing.md) | Adding a span, a span attribute, or an outcome value, or changing `packages/saas-cloudflare/src/runtime/trace.ts` |
| [docs/runtime/edge-caching.md](docs/runtime/edge-caching.md) | Adding a `revalidate` or `dynamic` export to a page, or changing any `Cache-Control`, `Vary`, or `Cache-Tag` header the Worker sets |
| [docs/runtime/cursor-cloud-environment.md](docs/runtime/cursor-cloud-environment.md) | Running anything in Cursor Cloud: the default Node is too old, and plain `pnpm dev` hangs without Cloudflare auth |

## Scope

Deliver what was asked, at the scope intended. If a better approach exists, say so in one sentence and continue as asked. Add no file, abstraction, or option that the task does not need.

Apply [mainline and scope control](.agent-guides/local/AGENTS.md#mainline-and-scope-control) when planning, delegating, debugging or recovering a task. Tool limitations and implementation hypotheses must not silently become new delivery requirements.

## Vinext and Checks

Vinext is Cloudflare's experimental Vite-based implementation of the Next.js API: `pnpm dev`, `pnpm build`, `pnpm start`, `pnpm run check:vinext`. GitHub Actions deploys; do not run `pnpm deploy`. Do not bring back `next dev`, `next build`, or OpenNext unless the user asks to migrate off Vinext.

### Check scope and ownership

**Default to task-scoped checks. Repository-wide checks belong to final integration and CI.** Completing a small task, handing work to another Agent, committing, or sending a final reply does not make it final integration. An implementation Agent validates its affected files and scenarios; the designated integration owner runs the full matrix once the combined source is ready.

Follow project design and governance rules on every change. Choose verification scope by work stage.

| Work stage | Choose |
| --- | --- |
| Module change or bug fix | `pnpm check:changed --file PATH` for your own changed files, plus the exact affected unit files or cases |
| User flow, routing, auth, browser or D1 behavior | The affected E2E, Storybook or integration files/cases; keep the real host, fixtures and assertions |
| Final integration or CI | The full matrix below, coordinated by one integration owner |

For ordinary small changes, include your implementation and affected test files in one `check:changed` call with repeated `--file`. Its `unit:targeted` stage runs in the original workspace under exclusive supervision. For a selected unit run, use `test:unit` with explicit test paths: it reads the same source and installed dependencies, with per-run writable cache/temp and bounded concurrency; it does not copy the project or install dependencies. Avoid running both commands for the same unchanged coverage. See [execution paths](scripts/checks/README.md).

Keep relevant source inputs stable while checks run; the queue does not prevent other Agents from editing files. Do not install dependencies or regenerate shared inputs concurrently with tests. Tests that write shared files, databases or ports need their own fixtures or exclusive execution. Build and browser gates retain their existing exclusive execution and state handling.

Pass explicit files/scenarios to the selected test command during task work. Reuse relevant existing tests; add tests only when needed to establish changed behavior. Use `--typed` or `--related` only when that additional type/dependency coverage is needed, not as a routine local default. A focused E2E may build through its existing setup; reuse that build rather than starting another one.

Reserve unfiltered test suites, repository-wide lint/typecheck, standalone production builds and Fallow audits for the integration owner or CI. State any unverified wider impact in the handoff instead of launching a second global run. Reuse passed checks for unchanged inputs and rerun only failed or newly affected scopes. Resource contention waits through the check runner; it does not justify bypassing its queue or starting another environment manually. See [check levels and ownership](scripts/checks/README.md).

The integration owner runs the following checks for the combined change. Scoped passes do not replace this final matrix:

| Final integration change | Integration owner runs |
| --- | --- |
| Any code change | `pnpm run lint`, `pnpm run typecheck`, `pnpm run test:unit` |
| Routing, RSC or server actions, bindings, middleware, build config, deployment | Also `pnpm run check:vinext` and `pnpm run build` |
| Stripe webhooks, the scheduler, bindings, SQL conditions | Also `pnpm run test:integration` |
| User journeys, routing, auth | Also `pnpm run test:e2e`; it runs `pnpm build` itself, so skip a separate `pnpm run build` |
| Final integration acceptance | 产品验收按本表；Fallow 工具审计按 [已确认的验收拆分](docs/development/application-composition/migration-plan.md#已确认的验收拆分2026-11-12)独立接收，不阻塞产品交付 |

- When real D1/KV/Queue behavior matters more than a mock, write the test in `tests/integration/`.
- Fix an `anti-slop/*` lint finding; do not cast around it (`tools/lint/anti-slop/UPSTREAM.md` covers updates). Keep `oxlint` and `@oxlint/plugins` at the same exact version.
- Mark an intentional fire-and-forget promise with `void`. When a type is wrong about runtime behavior, disable the type-aware rule on that line and say why.
- Tests must pass in forks that change names, domains, branding, resource names, and flags. Derive expected values from constants, config, or payload structure, never from template-specific copy or URLs. When a flag can disable a feature, skip its test when off and cover the disabled fallback.

## Code Style

- Functional, declarative TypeScript; no classes. Named exports. Lowercase-with-dashes directories. Framework-mandated entrypoints (Next page/layout/route files, the Worker entrypoint) and `Error` subclasses are the only exemptions.
- Order a file as: exported component, subcomponents, helpers, static content, types.
- Always use braces, with the body on its own line. Oxlint's `curly --fix` writes `if (x) {return null;}` on one line; expand it.
- A function you define with more than one parameter takes one named object. Callbacks whose signature a library sets are exempt.
- Use `function` for pure functions. Prefer interfaces over types. Use const objects, not enums.
- Comment only non-trivial logic, edge cases, workarounds, and business rules: why, not what, in 3 lines or fewer. Delete a comment only when it is no longer true. Keep a TODO until the work is done and verified.
- Add `import "server-only"` to server-only modules, except `page.tsx`. Use `pnpm`.
- Do not edit `apps/<id>/host/worker-configuration.d.ts`. Change `apps/<id>/host/wrangler.jsonc` and run `pnpm app --app <id> cf-typegen`.
- Put module-level tunables (batch sizes, TTLs, limits, prefixes, allowlists) at the top of the file. Put domain rules, types, policy constants and input schemas with their owning `packages/saas-server/src/modules/<domain>` module. Keep product facts in the selected application config; pure runtime utilities in their narrowest shared owner; cache tags and helpers in `packages/saas-cloudflare/src/runtime/cache.ts`.

## One Rule, One Home

Before you write a helper, constant, type, or schema, search for one and reuse it. Keep a one-off pattern inline.

- A business rule (a liveness predicate, a cap, an ordering) is one named function or constant. A second copy — a hand-negated predicate, the same rule as raw SQL, a private chunk loop, a local batch size — is a bug.
- Split the rule from the I/O: a pure selector that returns a decision, and a thin caller that acts on it. Test the selector without mocks.
- A preview and the mutation it previews call the same selector. User-facing copy that describes a rule must match the predicate; pin the pair with a test.
- Read each store once per request. Do not list the same store twice on one path under two failure policies.
- A new cap or retention limit needs a sweep for rows that already exceed it, not only a write-path check.
- When a binding accepts an array, send one array, not one call per item.
- Order writes so a failure leaves a safe state, instead of adding a repair write. Run destructive cleanup after the durable write: save the new thing, then revoke what it replaces.
- A comment must not describe another module's behavior. Name the module instead.

## Frontend and Next.js

- **Design tasks, not module introductions.** Before UI work, including prototypes, apply [task-centered interfaces](.agent-guides/local/scenarios/task-centered-interface.md): start from the user's object/content, actual state and action or decision; do not substitute explanatory copy for usable behavior. The guide defines removal rules, necessary-text boundaries and behavior-based review.
- Prefer server components for framework pages. For complex client workspaces, follow the selected rendering/navigation design and keep a server entry boundary. Keep `useEffect` and local state to a minimum.
- Wrap a reusable server-side read (auth, session, config, database) in React `cache`. Never wrap mutations, server actions, route handlers, or reads that must change within one request.
- Give layout chrome with its own async data a small server wrapper behind a local `Suspense`. Make a whole layout async only when it must block for auth, redirects, or a route-wide decision.
- Use RSC for server state in framework pages and typed data interfaces in client workspaces. Use Zustand only for real client state, and `nuqs` for query state with shallow updates by default. Match its adapter to the router owning the workspace.
- Follow the existing Tailwind, Shadcn UI, and Base UI design system: responsive, mobile-first, light and dark. Pair `container` with `mx-auto`.

### Routing, Caching, and i18n

- `apps/<id>/host/src/app/[locale]/layout.tsx` is the one root layout. Never create `app/layout.tsx`.
- Keep `dynamic = "force-dynamic"` on the root layout. No page exports `revalidate` or `dynamic = "force-static"`. Cache page data in KV through `setCacheScope`.
- Add a new static public page outside blog and docs to `STATIC_PUBLIC_ROUTES` in `apps/<id>/config/constants/public-site/public-routes.ts`.
- Only machine endpoints live outside `app/[locale]/`; each needs its segment in `NON_LOCALIZED_PATH_SEGMENTS` (a test checks this).
- Only the writers named in `packages/i18n/src/locale-cookie.ts` write the locale cookie. Call `resolveRequestLocale` and `localizedPathname`; do not re-derive a locale or a localized URL.
- Import i18n only from `@xsaas/i18n/client.ts`, `@xsaas/saas-vinext/i18n/server.ts` (signed-in `(app)` routes and server actions), `@xsaas/i18n/translator.ts` (public pages pass their `[locale]` param; also API, MCP, and shared lib code), `@xsaas/saas-vinext/i18n/navigation.ts`, and generated payload-free descriptors/types from `@xsaas/app/generated/i18n/`. Use `useMessages`/`getMessages` with generated property calls for static copy; keep dynamic keys at explicit formatting/error boundaries. For framework navigation, take `Link`, `redirect`, and `useRouter` from `@xsaas/saas-vinext/i18n/navigation.ts`; use `next/navigation` only for non-localized targets, `notFound`, and refresh-only routers. Inside an explicitly selected client workspace, use its router for internal navigation and the existing locale helpers for its base path; leaving the workspace uses the site navigation.
- User-facing copy, including admin tooling, emails and shared components in `packages/saas-client/src/components/`, goes through the catalogs with a row in every locale. Admin pages follow the URL locale; keep machine responses, identifiers, logs and user-authored content untranslated.

## Authentication

- Server: `getCurrentSession` from `packages/saas-vinext/src/utils/auth.ts`. Client: `useSessionStore()` from `packages/saas-client/src/runtime/state/session.ts`.
- Starter browser fixtures seed `test@test.com` / `password`; other applications own their fixtures (see the app README).

## Public API, OAuth, and MCP

One Zod/oRPC contract becomes a REST operation at `/api/v1`, an entry in `/docs/api`, an MCP tool, a generated SDK call and a generated CLI command.

- Declare public operations with `publicOperation` and explicit `serverAction: false | "module-name"`, then export the native `implement(contract).router(...)` binding. Register a new domain once in `publicContractDomains` in `packages/saas-server/src/contracts/public/index.ts`; it drives OpenAPI, generated HTTP composition and Actions. Do not add separate operation lists or manual public-domain mounts. Runtime `apiOperation` consumes contract policy before input validation. Run `pnpm generate:clients` after contract changes; never edit generated bindings or consumers.
- Write the `description` for an agent: what the operation does, changes, and returns.
- Call the existing `packages/saas-server/src/modules/**` service; do not reimplement business rules in a handler.
- Type every response mapper as `z.output<typeof schema>`; oRPC validates input and output at the transport boundary.
- `operationId`s and scope names are public contract. A rename renames a tool in configured clients.
- Do not translate machine responses. Throw `ActionError` with a stable code. A new code needs a `/docs/api/errors` row in every locale catalog. A refusal the caller can act on needs a row in `packages/saas-server/src/runtime/operation/error-details.ts`.
- Curate MCP tools with `MCP_TOOL_OVERRIDES`, `hiddenFromMcp()`, or `registerCustomTools`. Keep tool derivation and the document at build time.
- Do not add a spec-rendering dependency (Scalar, Swagger UI) for `/docs/api`.
- The API and MCP have no App Router request scope. Shared domain/runtime code uses `getTranslator`, and `cookies()`/`headers()` throw there.
- App code never touches the `OAUTH_RESERVED_KV_PREFIXES` key space.
- When the public surface changes, update `packages/saas-server/src/modules/content/llms.ts` and `apps/<id>/host/src/app/sitemap.ts`.
- The admin surface (`/api/admin/v1`, `/mcp/admin`) is a separate app, scope catalog, and document. Declare native contracts with `adminOperation`, explicit `serverAction`, and register each domain once in `adminContractDomains`. Generated HTTP mounting preserves deployment flags and lazy request providers; browser admission uses the real live cookie-admin gate. Never move an admin scope, route, or document into the public ones.

## Database and Migrations

- D1 has no transactions. For writes that must land together, use one D1 batch: Drizzle `db.batch([...])`, or `db.$client.batch([...])` for raw statements.
- Do not pass `id` on insert or update. Do not write SQL migrations by hand; run `pnpm app --app <id> db:generate [MIGRATION_NAME]`.
- Add one new migration per commit unless a human permits more. Otherwise delete the incremental files, regenerate one migration, and reset the local dev DB.
- No database-level defaults (`.default(...)`, SQL `DEFAULT`), also on new tables; `$defaultFn()` is fine. New columns are nullable and unconstrained. Prefer `index()`/`uniqueIndex()` over `.unique()`. Treat `DROP COLUMN` and generated-column changes as destructive.
- **The tripwire:** after `pnpm app --app <id> db:generate`, read the full SQL and snapshot diff. `CREATE TABLE __new_*`, `INSERT INTO __new_* ... SELECT`, `DROP TABLE`, `PRAGMA foreign_keys=OFF`, or a `DROP COLUMN`/`ADD COLUMN` pair means a table rebuild. Stop, do not apply or deploy, and fix the drift. Never hand-edit those statements out or force them through with `PRAGMA legacy_alter_table` or `defer_foreign_keys`.

## Cloudflare

- Get bindings from `cloudflare:workers` in server-only code; use `getCloudflareContext` when you also need request `cf` metadata.
- Add a new environment variable to `apps/<id>/host/.env.example` unless it is a public value in `apps/<id>/host/wrangler.jsonc`. After you add a primitive to `apps/<id>/host/wrangler.jsonc`, run `pnpm app --app <id> cf-typegen`.
- Reuse the existing KV namespace.
- **Every KV `put` passes a TTL.** KV never evicts, so a key without one lives forever. Omit it only for a key space closed by code (a fixed set of names), and say so in a comment. A helper that writes for a caller takes the TTL as a required parameter.
- A TTL that paces work must outlive its interval (`PACED_RUN_TTL_INTERVALS` in `packages/saas-server/src/modules/scheduler/paced-run.ts`).
- On every upgrade of a third-party KV writer, including `@cloudflare/workers-oauth-provider` on `OAUTH_KV`, re-audit its key prefixes and TTLs.
- Queue messages carry IDs and small fields. The consumer loads the full record.
- Keep edge-only routing and header forwarding in `apps/<id>/host/worker-entrypoint.ts`.
- Cloudflare MCP: query Turnstile and Images in separate `execute` calls. Together they can fail with `10000: Authentication error`.

## Async Work

- `Promise.all` independent consecutive awaits. Leave borderline cases sequential.
- Keep sequential: guards before what they guard, reads that must see an earlier write, D1 or cross-store writes, awaits split by an early return, and load-bearing error fall-through.
- Never `Promise.all` over an unbounded array; use `mapInBatches` from `packages/saas-server/src/runtime/utils/async/map-in-batches.ts`.
- Give each post-commit effect its own `.catch`, so it cannot fail the committed write (see `renameTeam` in `packages/saas-server/src/modules/teams/teams.ts`).

## Forms, Validation, and Server Actions

- Zod schemas live with their owning server module or shared contract declarations and import `z` and helpers from `packages/saas-server/src/contracts/validation.ts`. Use one schema on client and server, and export its inferred type.
- **Every input string and array states a maximum.** Use the domain limit, the field rules in `packages/saas-server/src/contracts/schemas/fields.ts`, or the ceilings in `apps/<id>/config/constants.ts`. `packages/saas-server/src/contracts/schemas/bounded-strings.test.ts` discovers public/admin/browser/authentication operation inputs from canonical package/application contract roots and fails on an unbounded leaf; declare new API inputs in the owning contract instead of maintaining a test list.
- A user-facing validation message is a key, not English copy. Use the `packages/saas-server/src/contracts/validation.ts` helpers, `validationKey`, or `encodeValidationMessage`, and add new keys to `Client.Validation` in every locale catalog.
- Reuse matching public/admin procedures; private browser operations use `browserOperation` in `packages/saas-server/src/contracts/browser/` and native bindings under `packages/saas-vinext/src/actions/operations/`. Register each domain once in its canonical root with typed required `contextProviders` or one `createContext` factory. Factories run after admission inside the invocation; handlers consume native capabilities, never import application factories or default services. Framework callers import generated Actions; pure React SPA callers import the generated browser HTTP projection from the same operation declarations. Bearer Actions require explicit `sessionAuth`; CMS browser operations declare `capability: "cms"`. Browser completion uses the shared `onSuccess` seam. No page-local forwarding Actions, duplicate registries or HTTP endpoints merely to generate private Actions. See [the migration guide](docs/development/contract-driven-migration.md).
- Client forms use `react-hook-form` with `zodResolver`. For common Action feedback, use `useAppAction` from `packages/saas-client/src/hooks/use-app-action.ts`; keep page-specific callbacks in the caller. Native `useAction` remains appropriate for background reads or specialized presentation. Follow the [migration guide](docs/development/contract-driven-migration.md) before migrating existing flows.
