# Shared translation boundary

Read [the runtime map](src/README.md) before changing this package.

| Change | Canonical source / constraint |
| --- | --- |
| Locale declaration policy | [config.ts](src/config.ts); app identities/defaults/descriptors remain behind `@xsaas/app/config/i18n/config.ts` |
| Message import and cache behavior | [message-resources.ts](src/message-resources.ts), [message-catalogs.ts](src/message-catalogs.ts); cache only inert catalog values and retry rejected imports |
| React translation | [provider.tsx](src/provider.tsx), [client.ts](src/client.ts), [client-messages.ts](src/client-messages.ts); no Next, Worker, server-only or generated Actions dependencies |
| Provider supply | The selected app's `config/i18n/client-scopes.ts`; [client-namespaces.ts](src/client-namespaces.ts) exposes its exact provider supply. Scan real value imports, including lazy modules. Descendant and separate provider entries stop traversal; ancestor directories must retain the nested provider's own seeds. Host loading fallbacks use the root supply. Keep strict missing/unused/orphan assertions. |
| Request/session locale or framework navigation | Edit the owning [Vinext adapters](../saas-vinext/src/i18n/README.md), never this package |
| Locale preference writes | [locale-cookie.client.ts](src/locale-cookie.client.ts) calls the selected app's generated browser HTTP preference export; save before device cookie/navigation |
| Absolute locale URLs | [absolute-localized-url.ts](src/absolute-localized-url.ts) combines the canonical pathname with selected SITE_URL or explicit baseUrl; preserve base path by string joining |

Generated catalog types and message descriptors belong to the selected app's `generated/i18n`; never introduce a package-local fallback or hardcode an application path. Preserve locale URL/cookie precedence, default-language elision, display timezone and exact resource namespaces. Run task-scoped generation and checks per root [AGENTS](../../AGENTS.md#check-scope-and-ownership).
