# Server composition

Read [the composition map](README.md) and [the accepted server/data model](../../../../docs/development/application-composition/server-and-data.md). Native domain contracts and rules belong to [modules](../modules/AGENTS.md); composition selects concrete providers and their lifetime.

| Work | Boundary and source |
| --- | --- |
| Application business code calls shared services | [services.ts](services.ts) accepts named native provider factories. Construct one scope per admitted request or trusted task; pass a use case only its required capabilities. Never retain this scope in a Worker isolate. |
| Cookie HTTP calls existing native services | Transport supplies both [trusted session](../modules/identity/auth/cookie-session-scope.ts) and [request/response capabilities](../runtime/utils/http/request-transport.ts) through the complete provider/procedure invocation. An explicit anonymous session never falls back to framework cookies. |
| Framework requests call native authentication | [identity/auth-actions.ts](identity/auth-actions.ts) selects the request transport; the Vinext adapter owns mutable framework cookies. Fresh native-auth header reads must observe earlier cookie writes. |
| Workspace SPA needs native data | [teams/browser-reads.ts](teams/browser-reads.ts) implements the [WorkspaceReads](../modules/teams/browser-read-contracts.ts) contract. Admission precedes acquisition; native team/key guards retain live object authorization. |
| Select product input | Use `@xsaas/app/*` or explicit native inputs. The selected application owns commercial bundling, schema/relations, configuration, generated clients and final contract selection. Shared source does not import a concrete application. |
| Change HTTP or MCP entrypoints | [public.ts](public.ts), [admin.ts](admin.ts), [http.ts](http.ts) keep isolate graphs lazy and separate surfaces. Providers execute after admission. Generated mounts derive from the selected application's canonical contract roots. |
| Select optional operation/content behavior | [http-operation.ts](http-operation.ts) supplies native CMS and audience guards to the generic pipeline; a declared policy without its guard fails closed. [content/index.ts](content/index.ts) injects existing code/blog page-fact contributors; minimal file consumers omit them without importing those implementations. |

Construction is not authorization. Reuse service instances and request database sessions only within their valid scope; do not cache mutations or live authorization results. Preserve native D1 batches, effect ordering, financial replay and post-commit failure isolation. React render caching alone does not deduplicate HTTP reads; reuse an explicitly read basis when composing a view.

Run task-scoped generation and checks per root [AGENTS](../../../../AGENTS.md#check-scope-and-ownership).
