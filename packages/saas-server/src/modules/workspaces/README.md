# Workspaces

A user is an identity; a workspace is an independently billed tenant. Nullable personal ownership
distinguishes shared teams from the sole permanent personal tenant. The authoritative lifecycle and
scenarios remain in [personal workspaces](../../../../../docs/identity/workspaces.md).

The [native contract](contracts.ts) exposes `PersonalWorkspaceService.ensurePersonalWorkspace` for
trusted session hydration and onboarding. `createPersonalWorkspaceService` takes an explicit Repo,
clock and entropy; [application composition](../../composition/teams/workspaces.ts) selects the Repo.
The service validates a permanent active system-owner membership before returning an existing
personal tenant. Invalid ownership is an integrity failure, never a reason to create a replacement.
Ineligible identities return null; unknown storage failures propagate for retry.

Native hydration can supply its current authoritative owner projection to avoid reading the same
user again. The owner id must match the requested user; callers without that projection still read
the owner. Supplying facts never bypasses personal membership validation or live SQL eligibility
inside provisioning writes, and facts must not be retained across requests or mutations.

The [personal Repo](repository/README.md) preserves one batch for tenant and membership, including verified/unbanned
eligibility and unique personal ownership in the write. Known ownership/slug collisions are followed
by a read of the winning complete graph. Primary D1 sessions are scoped to the invocation.

The storage-independent [workspace model](model/README.md) owns the durable tenant value. Repo
contracts and clients live under `src/repo/workspaces/`; domain consumers do not construct them.

`@/lib/workspaces/policy` is the browser-safe pure entry for kind, permissions, product mode,
selection and add-on availability. These rules have no service instance. Provisioning is never part
of API-key admission, and selected workspace never transfers ownership or subscription entitlement.
