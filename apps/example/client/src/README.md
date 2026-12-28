# Member library and public preview

[app.tsx](app.tsx) selects ProductApp's data router with native session runtime/gate, sign-in and `/dashboard/*`. [identity.tsx](identity.tsx) consumes canonical password sign-in/sign-out declarations selected by the real [server composition](../../server/README.md); derived clients still require central generation.

| File | Responsibility |
| --- | --- |
| [workspace-library.tsx](workspace-library.tsx) | Selected workspace, bounded pages, article choices, create form and exact-reference recovery |
| [workspace-library-editor.tsx](workspace-library-editor.tsx) | Member/staff note editing and deletion, expected revision and explicit reconciliation |
| [library-entry-content.tsx](library-entry-content.tsx) | Shared article resolution, saved notes and revision presentation for member/staff lists and reconciliation |
| [library-operations.ts](library-operations.ts) | Thin wrappers over generated native calls; conservative classification of unconfirmed writes |
| [use-library-draft-guard.ts](use-library-draft-guard.ts) | Data-router path/query/history blocker plus document-link and unload protection |
| [use-library-location.ts](use-library-location.ts) | One nuqs URL model; serialize then submit navigation through the router so refused navigation preserves the editor |
| [preview.tsx](preview.tsx), [library.tsx](library.tsx) | Separate anonymous publication entry and actual generated public read |

Reads consume the shared `{key, workspaceId, read({signal})}` hook. Drafts and original uncertain inputs live under its safe scope key: ordinary completion hides/reloads authorized data without discarding the editor, while identity/workspace/query changes and authorization refusal clear private state. Unconfirmed writes disable replay and offer explicit current-state reads. Internal path/query/back/forward changes use the router blocker; document exits use the shared link predicate and beforeunload. Drafts are not persisted after leaving. Real [Admin](../../admin/src/README.md) reuses the editor with separate staff operations. [Standalone](../dev/README.md) and [Host](../../host/README.md) use the same application exports.

Create and edit retain form/mutation state in their existing draft owners. Edit and delete share one failure classifier; reconciliation is an explicit read and never repeats a mutation. Adopting a current entry refreshes the existing scoped reads so its article state is current too. Failed article-choice refreshes retain the create draft and exact-reference recovery, expose retry/cancel, and disable creation until choices are ready. The picker uses the current creation-reference contract; recovery accepts the original persisted reference.

Member/staff lists, editing and both reconciliation paths consume the native article resolution. Available metadata supplies its actual title/link; unavailable and unresolved show distinct messages without an inferred title/path. Notes and revisions remain visible, and metadata state does not lock editing or deletion. Unconfirmed commands and revision conflicts retain their existing mutation locks. The [workspace journey](../../tests/e2e/workspace-library.test.ts) controls only read metadata while preserving real Worker writes and stored-note assertions; native source-failure coverage belongs to the [domain tests](../../tests/unit/README.md).

Visible copy comes from [application messages](../../messages/README.md). Change operations at [pure contracts](../../contracts/README.md), then centrally derive bindings. Shared hook/wrapper source is installed; generated bindings, native browser behavior and combined-source checks remain central receiving requirements.
