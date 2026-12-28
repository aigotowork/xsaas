# Workspace values

[contracts.ts](contracts.ts) owns durable `Workspace`, trusted `PersonalWorkspaceOwner` and the canonical `WorkspaceKind`/`WorkspaceMode` vocabulary. [index.ts](index.ts) provides type exports without loading service or repository implementations.

Workspace services, native session identity, Teams and repository contracts consume these declarations. Public team listings use the narrower TeamSummary projection. Applications select their current workspace mode and reexport the native types; selected mode and business limits remain application input.
