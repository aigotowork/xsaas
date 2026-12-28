# Shared Admin

Read [README](README.md) for the public entry, selection and state contracts, then [the source directory guide](src/README.md) for composition, runtime, features and test fixtures.

| Change | Owner / source |
| --- | --- |
| Installed tasks, URLs or navigation | `src/composition`; one contribution declares both route and optional menu entry |
| Router, query cancellation, errors or authorization-boundary lifetime | `src/runtime` and `src/app.tsx` |
| Management UI or forms | `src/features`; preserve colocated regression cases |
| CMS list/new/edit/history/dirty state | [Workspace contract](../../docs/admin-console/client-workspace.md), `src/features/cms/[collection]/_workspace` |
| Editor controls or messages | [Editor guidance](src/features/cms/_components/editor/AGENTS.md); CMS adapter injects UI messages |
| Product selection and dev/host entries | `apps/<app>/admin`; manifests/tsconfigs remain tooling-owned during migration |
| Missing read capability | Canonical browser contracts/procedures/providers in saas-server; request the exact contract from its owner |

Keep the browser graph pure React and canonical cookie HTTP. Import generated browser bindings, never generated Actions, Next runtime, server composition, bindings or server-only providers. `next-themes` is a pure React theme provider. Use shared client navigation/action adapters. Every server operation authorizes the actual current caller; menu visibility never grants access.

One data router owns Admin history with a locale-only basename and full `/admin/...` paths. CMS contributions reuse it. Do not nest a browser router or add a second global nuqs history patch. Keep URL query state in nuqs, dirty baselines in forms, internal blockers in the router and external/unload protection in the leave guard. Read signals must reach HTTP; route cache and lifetime share `adminSessionBoundary` plus locale. Completion invalidates native reads and revalidates routes.

Storybook read scenes use exact-importer typed browser substitutes and a fresh QueryClient in `adminScene`. Render hook components as React elements; only explicit `loadScreen`/`loadFulfillmentInvestigation` functions may be awaited outside React. Native admission is tested at the HTTP/server boundary, not simulated by a UI factory spy.

Run task-scoped checks per root [AGENTS](../../AGENTS.md#check-scope-and-ownership). Do not edit generated outputs, another owner's files or manifests/tsconfigs.
