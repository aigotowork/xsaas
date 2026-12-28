# Personal and shared workspaces

> [文档地图](../README.md) · [领域入口](README.md)

Implementation status: persistence, service authorization, API, session and billing experience are implemented. Full unit/integration suites, browser acceptance in both product modes and the final audit passed; exact results and local log paths are in the [delivery](../../.controller/personal-workspace/delivery.md). This document owns domain meaning and scenarios.

`user` is an identity. `team` is the resource and subscription tenant. A team with `personalOwnerId` is that user's sole personal workspace; a null owner denotes a shared team. Selection chooses a working context, never ownership or entitlement inheritance. A personal subscription and every shared subscription remain independent.

| Boundary | Invariant and owner |
| --- | --- |
| Persistence | Unique nullable personal owner on team; provision team and permanent system-owner membership in one D1 batch; leave existing teams shared |
| Authentication | Provision on verified, unbanned cookie-session or OAuth-principal team hydration; refresh old snapshot versions; retry after failure without a duplicate; API-key admission does not provision workspaces |
| Authorization | Live membership plus personal owner identity; personal owner retains dashboard/billing/settings/API-key rights, excludes collaboration/deletion; credential audience still narrows access |
| Product mode | `WORKSPACE_MODE` selects `teams` (default) or `personal`; personal exists in both; personal mode blocks new shared creation/invites/joins server-side, preserves historical shared access/admin/billing |
| Selection | New sessions prefer personal; valid explicit shared selection survives in teams mode; personal mode generic navigation defaults personal; selection remains per session |
| Billing | Direct personal billing entry; existing team-scoped services, Stripe reconciliation, trials and entitlement policy; no joined-team entitlement inheritance |
| Lifecycle | Personal workspace cannot be invited into, transferred, independently deleted or have its owner removed; ban/unban reuse current owner cancellation policy; cancellation retains data |

No account erasure/tenant deletion operation is currently supplied by the template. Future erasure must settle billing, remove tenant dependents and personal owner relation before deleting the user. Switching product modes preserves all existing database and Stripe state; re-enabling teams restores growth controls. Pending shared invitations cannot be accepted while personal mode is active, and remain governed by their original expiry.

A personal membership must remain active, use the system owner role, and have no expiry. Even a future expiry fails closed for personal ownership; ordinary shared membership expiry still follows its existing time-based rule. A malformed durable personal tenant is reported as a data-integrity failure, never silently replaced with a different free tenant or reassigned to another identity.

Native browser hydration supplies the authoritative owner projection already loaded with the session, avoiding a second owner read. The trusted provisioning service checks that this owner's id matches the requested user; callers without current owner facts still read D1. The personal graph and permanent membership checks remain mandatory. First provisioning still rechecks live eligibility in the atomic D1 batch and reads the durable winner after writes or a known unique conflict.

Personal billing omits seat promises and refuses new seat-only add-on purchases in the action as well as the UI. Resource add-ons remain available through the existing catalog. Existing active add-ons remain visible and removable, including an entry whose capacity is no longer relevant; quantity zero is always permitted by the workspace availability rule.

Schema migration adds only a nullable column plus unique index, generated with Drizzle Kit and audited for table rebuilds. It never moves paid teams, guesses personal ownership from member counts, or backfills data in SQL. Existing verified users acquire a new free personal workspace on their next cookie-session or OAuth-principal team hydration; shared subscriptions stay on their current IDs. API-key admission reads current credential and owner state without provisioning a workspace. Banned/unverified users acquire none until eligible. No production migration or live billing change is part of implementation acceptance.

Canonical scenarios and evidence obligations:

| ID | Starting state and meaningful flow | Expected result / evidence |
| --- | --- | --- |
| PW1 | New password/passkey user verifies email, or a verified Google user signs in; open dashboard and Billing | One personal workspace and owner membership; no team naming/creation; own billing renders directly; browser + D1 |
| PW2 | Existing verified account has a paid shared team and current-version upgrade; sign in/refresh twice, concurrently provision | Exactly one new free personal workspace, stable ID; shared membership, customer/subscription IDs and entitlement state unchanged; real D1 integration |
| PW3 | Two provisioning calls race; an injected statement fails; retry | No ownerless team or duplicate, rollback on failure, subsequent success; real D1 integration |
| PW4 | Team-capable owner selects a shared workspace, refreshes, opens Billing; signs in another device | Explicit selection retained on that session; new device defaults personal; paid shared plan never upgrades personal resources; policy/session tests + browser |
| PW5 | Personal-only fork and a crafted direct/API request attempt shared creation, invitation or token/ID acceptance | Backend refuses growth; fresh UI has no team setup; historical shared members still open/administer/cancel existing team; mode unit/integration + browser |
| PW6 | Foreign user/foreign scoped key attempts personal access, even with an illicit active membership; owner attempts invitations/member removal | Live authorization refuses, owner membership cannot be removed, audience cannot expand; integration |
| PW7 | Owner is banned then unbanned, or cancels own subscription | Current ban service cancels owned personal/shared subscriptions, excludes merely joined teams; unban retains tenant/data but no paid restoration; existing and focused integration |
| PW8 | Billing flag off; different enabled locales; personal/team navigation | Disabled billing fallback remains usable, translated chrome in every locale, existing team URLs/payment returns work; unit + browser |

Current scenario evidence:

- PW1/PW2/PW3: [D1/KV provisioning tests](../../tests/integration/personal-workspace.test.ts) cover verified hydration, concurrency, rollback/retry, verification refresh, old cookies, caps and unchanged paid shared rows. Password/passkey/Google creation all enter the same hydration contract. [Personal workspace browser tests](../../apps/starter/tests/e2e/personal-workspaces.test.ts) passed in both modes, checking the durable membership, direct billing, stable ownership across sign-ins and preserved shared billing rows.
- PW4/PW5/PW6: [workspace service tests](../../tests/integration/workspace-policy.test.ts), [REST route tests](../../tests/integration/api-routes.test.ts), [MCP tests](../../tests/integration/mcp-server.test.ts) and [pure policy tests](../../packages/saas-server/src/modules/workspaces/policy/policy.test.ts) establish separate ownership, both product modes, live personal-owner restrictions and scoped-key isolation. Browser tests passed for retained shared selection in teams mode, personal selection in a new session, historical shared access/billing in personal mode and disabled shared-creation controls.
- PW7: [ban integration tests](../../tests/integration/user-ban.test.ts) verify cancellation of personal billing, preservation of a merely joined team's subscription and retained personal ownership/customer history after unban.
- PW8: catalog parity, namespace usage, personal billing routing and billing-action unit tests pass. Personal workspace browser cases passed for every enabled locale (en/es/zh) in both product modes and retain enabled/disabled billing branches. The complete default-mode E2E suite passed all 89 tests; the personal-mode acceptance suite passed all 5 tests. These are local Worker/D1 checks; production Stripe purchases and production migration were outside the assignment.

Native contracts: [schema](../../apps/starter/db/schema.ts), [provisioning contract](../../packages/saas-server/src/modules/workspaces/contracts.ts), [product configuration](../../apps/starter/config/constants/workspaces.ts), [pure workspace policy](../../packages/saas-server/src/modules/workspaces/policy/index.ts), [session hydration](../../packages/saas-vinext/src/utils/session-user.ts), [live membership](../../packages/saas-server/src/composition/teams/membership.ts), [team services](../../packages/saas-server/src/modules/teams/contracts.ts), [billing](../../packages/saas-server/src/modules/billing/team-billing.ts), [entitlements](../../packages/saas-server/src/modules/billing/entitlements/team-plan.ts), [billing screen](../../packages/saas-client/src/features/dashboard/billing/workspace-billing.tsx). Public API summaries expose kind; operation IDs, scopes and the historical account-wide credential audience remain unchanged.

Service construction and dependency boundaries are documented by [Teams](../../packages/saas-server/src/modules/teams/README.md) and [Workspaces](../../packages/saas-server/src/modules/workspaces/README.md). The service-architecture SOURCE refactor has separate pending verification in its original Task; earlier scenario evidence above describes the preceding implementation.

Application composition keeps [personal provisioning](../../packages/saas-server/src/composition/teams/workspaces.ts) independent of cookie authorization. Session hydration and Promotion onboarding consume that trusted capability directly. [Selection composition](../../packages/saas-server/src/composition/teams/selection.ts) separately supplies the real-cookie guard, current membership reader and native session mutation; selecting a workspace still authorizes before changing only that session. The session reader never imports selection or a service that needs its own session authority.
