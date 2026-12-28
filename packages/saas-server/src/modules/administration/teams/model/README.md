# Staff workspace model

Owns the trusted staff workspace projection values used by [AdminTeamReader](../README.md) and
the [Teams Repo](../../../teams/repository/README.md). `toDisplayName` preserves the shared first/last
name fallback, including null when both stored names are empty.

Import named values and the pure display policy from `@/lib/admin/teams/model`. This module has
no database, application, authorization or request dependency.
