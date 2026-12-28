# Staff library composition

[app.tsx](app.tsx) selects the actual shared AdminApp with app messages and disabled optional CMS. [features.tsx](features.tsx) supplies translated navigation and native screens; [library-screen.tsx](library-screen.tsx) opens a workspace by ID, lists bounded rows and delegates note editing/deletion to the common [business editor](../../client/src/workspace-library-editor.tsx) with staff operations.

Lists and reconciliation reuse the [member presentation](../../client/src/library-entry-content.tsx): actual available title/link, confirmed unavailable or unresolved metadata, and stored note/revision. Article resolution does not remove staff editing or deletion controls; authorization and unconfirmed-command locks remain independent.

The loader's native cancellation check only returns the screen; actual business readiness belongs to the scoped HTTP read. No fake actor/context or public-data substitute is constructed. Both [standalone bootstrap](../dev/README.md) and [Host mounting](../../host/README.md) consume this same app export. [shell.tsx](shell.tsx) selects only library labels and account links inside the real Intl/router/query runtime. The shared router query adapter preserves draft blocking for workspace/query changes. Generation and actual staff/browser receiving remain outstanding.

See [server composition](../../server/README.md) for admission and publication rules, or [application inputs](../../config/README.md) for locale and capability choices.
