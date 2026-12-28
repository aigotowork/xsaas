# Versioned billing catalog

Resolves immutable product/package/meter definitions and integer pricing for Billing, Promotion and catalog administration. Canonical JSON and the append-only release manifest belong to the selected application's `catalog/`; [starter's source](../../../../../../apps/starter/catalog/README.md) is one application input. New sales never rewrite retained purchase terms.

| Entry | Responsibility |
| --- | --- |
| [contracts.ts](contracts.ts), [schemas.ts](schemas.ts) | Native definitions and bounded draft/release validation |
| [registry.ts](registry.ts) | Reference and semantic-identity validation |
| [resolve.ts](resolve.ts), [amounts.ts](amounts.ts) | Package/grant resolution and shared amount combination |
| [pricing.ts](pricing.ts) | Safe integer quotes with pinned definition revisions |
| [drafts.ts](drafts.ts) | Create, clone, validate and export unpublished drafts |
| [bundled.ts](bundled.ts), [index.ts](index.ts) | Delegate the default registry to `@xsaas/app/server/catalog.ts` and expose native constructors |
| [tests/](tests/README.md) | Definitions, pricing and release behavior |

The catalog selects no database, resource owner or provider. Trusted Billing callers authorize targets and select quota windows; commerce owns provider bindings and payment anchors.

Read [catalog definitions and release workflow](../../../../../../docs/billing/catalog.md) for semantic IDs, grant combination, a complete product example, baseline verification and reference packages. Runtime code consumes bundled files without filesystem or git access.

The application's server adapter owns eager Vite JSON globs with default exports. This avoids the preview's Next transform rewriting JSON import attributes into legacy assertions and keeps shared code independent of the application layout. The exact manifest key still passes through native schema validation and registry creation; missing or malformed input fails instead of substituting an empty catalog. Explicit consumers can supply their own validated `createCatalogRegistry` result. [Application isolation tests](tests/application-isolation.test.ts) retain separate prices/identities and immutable parsed snapshots.
