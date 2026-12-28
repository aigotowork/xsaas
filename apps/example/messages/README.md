# Lumen message catalogs

The application owns its copy and locale catalog. [en](en/README.md) is the explicitly selected English catalog; the app does not load Starter messages.

[Locale/scopes](../config/i18n/README.md) select served locales and provider namespaces. Shared [translation tooling](../../../packages/tooling/src/i18n/README.md) derives typed descriptors and resource loaders into app-local `generated/i18n`; those outputs are not handwritten.

Root and Product scopes select Example, Errors and Validation. Admin additionally selects Admin.Shell, Sidebar.user, ThemeSwitch and Settings.Nav for the real shared shell and account links. Example owns member/staff copy and mutation recovery; Validation carries bounded note/identifier and password/email messages. Existing Blog/Docs metadata and the original Billing parent title install no feature or endpoint; do not copy the Starter catalog to satisfy unselected imports.

The article-resolution messages distinguish confirmed current unavailability from temporarily unresolved metadata, without describing either as a failed note read. Saved revisions are formatted as numbers. Both audiences and current-entry reconciliation consume the same keys; copy review and descriptor generation use the selected application's shared workflow below.

[review-state.json](review-state.json) tracks this application's initial English source baseline independently. The recorded agent source review covers library states and the original declaration metadata; it does not claim separate human translation approval. The controller explicitly accepts the new real rate-limit key and cleans up removed title records through the shared [review workflow](../../../docs/i18n/translation-review.md) before regenerating.
