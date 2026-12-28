# Staff workspace reads

[AdminTeamReader](contracts.ts) owns five trusted staff projections: the workspace collection,
the blocking detail header, and capped member, pending invitation and live customer-key sections.
Import its named contracts and constructor from `@/lib/admin/teams`; shared projection values and
the display-name fallback belong to the pure [model](model/README.md). It grants no authorization.
Browser entrypoints must pass the live staff guard before composing or invoking a reader; any future
machine entrypoint must retain its own live identity, audience and scope guard.

[createAdminTeamReader](reader.ts) takes `{ repo, roles, now }` and returns `AdminTeamReader`.
It applies workspace-kind, default-plan, membership-liveness, role-name and truncation policy over
the typed [AdminTeamRepo](../../teams/repository/contracts.ts). SQL and row mapping belong to
that Repo client; reader construction performs no I/O.

- The Repo is built by application composition with the request's primary-consistent Drizzle D1
  session. Every collection, search, count, window and ownership query uses that supplied session.
- `roles` is the native `Pick<TeamAdministration, "createCustomRoleNameResolver">` capability.
  Members and invitations each resolve their bounded row set in one call; Teams owns custom-role
  lookup batching and team matching. A role failure propagates.
- `now` is a required trusted clock, invoked during each time-sensitive read. Member rows share
  one observed boundary after role resolution. Invitations use the existing inclusive `>=` expiry
  boundary; key liveness uses the existing strict `>` boundary.

[Application composition](../../../composition/teams/administration.ts) supplies the current Repo,
TeamAdministration and server clock. Create readers per request or task, never in the isolate graph.
The detail page keeps its primitive-keyed React `cache` around the guarded header lookup shared by
metadata and rendering. The three sections still stream under their existing Suspense boundary,
after an independent staff guard. Mutations and authentication do not move into this reader.
Billing supplies its workspace lookup from this application reader through its own native dependency.

## Preserved query semantics

The collection searches name, slug or a member email using one EXISTS predicate for count and page,
so multiple matching members never duplicate a workspace. Collection order remains newest creation
first. Total membership counts include the stored roster, including inactive rows. Previews select
at most four members per team using a partitioned rank by joined time and user ID. Counts, previews
and owners chunk team IDs in groups of 50, retaining D1's 100-parameter budget including the rank bind.

Workspace kind comes from the shared workspace policy. A personal owner comes from the durable
`personalOwnerId` relation even when the roster is malformed. Shared owners come from system-owner
membership rows. Missing plans retain the domain default. The detail header loads no preview and
throws `NOT_FOUND` for an unknown workspace.

Member, invitation and key sections read cap + 1 and return `{ items, hasMore }`: 500 members,
100 invitations and 100 keys. Their existing join/expiry/creation ordering is unchanged. Membership
activity uses the native Teams policy with the injected time, including the personal-expiry rule.
Only unaccepted, unexpired invitations appear. Key reads reuse Identity's public-catalog scope
predicate and live-key SQL; revoked, expired, internal, mixed and unknown-scope rows stay excluded.
Projections select no key hash or secret. These are read-only queries with no schema or write changes.

## Verification sources

[Injected reader tests](tests/reader.test.ts) use isolated, explicitly synthetic SQLite databases,
role capabilities and clocks. They cover instance independence, zero-I/O construction, search
counts, durable ownership, time boundaries, section truncation, safe key projection and dependency
failure. [D1 integration tests](../../../../../../tests/integration/admin-teams-listing.test.ts) retain the
real window/search/parameter-budget coverage and inject the native TeamAdministration with the same
D1 session; a cross-team role fixture checks its membership and invitation projection.

The focused reader suite and real D1 listing suite have passed during this rollout. Exact commands,
counts and concurrent-workspace limits are recorded in the [Teams rollout task](../../../../../../.controller/engineering-governance/tasks/repo-teams.md).
