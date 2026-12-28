# Shared product browser domain

Read [README](README.md) and root [AGENTS](../../AGENTS.md#check-scope-and-ownership). Run task-scoped checks for affected client coverage.

| Change | Native source / invariant |
| --- | --- |
| Application composition | [ProductApp](src/product-app.tsx); the selected app owns routes, messages, brand geometry and mount props. Starter uses one `app.tsx` in Vite and production. |
| Feature navigation | [navigation](src/runtime/navigation.tsx); internal paths use the owning router, cross-workspace and cross-locale paths document-navigate. Inject host navigation at framework boundaries. |
| HTTP forms and reads | [action](src/runtime/action.ts), [useHttpRead](src/runtime/use-http-read.ts), [useAppAction](src/hooks/use-app-action.ts); use selected-app `generated/browser` exports. Never import generated Actions, Next runtime or application server composition. |
| Identity | [session policy](src/runtime/session-fetch-policy.ts), [useFetchSession](src/hooks/use-fetch-session.ts), [session runtime](src/runtime/product-session.tsx); preserve revision, abort, passive-error retention and expiry semantics. Server operation admission remains authoritative. |
| Product screens | [feature map](src/features/README.md); domain models and validation remain canonical in their owning contracts. Read failures must remain distinct from empty results. |
| UI primitives | [UI package](../ui/README.md); visuals take explicit geometry/messages/props. Keep product state and business layout here. |

Every exported TSX declaration needs an immediately preceding `@aiPurpose` and `@aiUsage` contract. Keep named runtime APIs small; reuse canonical schemas and inferred HTTP output types. Tests and stories may inject explicit read snapshots, while production features read real HTTP state.
