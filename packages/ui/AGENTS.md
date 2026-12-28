# Shared UI package

Read [README](README.md), then [source guidance](src/AGENTS.md). UI owns visual primitives and generic editor infrastructure. Product session, API calls, application branding and catalog selection belong to consumers.

Use explicit inputs: BrandMarkProvider for geometry, FormValidationProvider for message formatting, EditorMessagesProvider for editor labels. The canonical SVG ID namespace utility lives in `src/lib/icon-id-namespace.ts` and is also consumed by the server sanitizer. Keep one implementation.

Exported TSX declarations require immediate `@aiPurpose`/`@aiUsage` contracts. Generated component guides are derived from declarations and `.xmeta.yaml`; edit those sources. Run task-scoped generation and checks per root [AGENTS](../../AGENTS.md#check-scope-and-ownership).
