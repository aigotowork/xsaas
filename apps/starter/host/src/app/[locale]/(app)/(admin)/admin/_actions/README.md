# Native operation and framework completion regression coverage

CMS operation bodies live in [the server-owned operation tree](<../../../../../../../../../../packages/saas-server/src/runtime/http/browser/operations/cms/README.md>). These tests retain native cache reporting, media storage/delete ordering and supplied-capability behavior. Their isolated body fixture does not model real transport admission, quotas or provider ordering; those belong to the HTTP and Action adapter suites.

Framework refresh is separate: generated Actions register [completion callbacks](<../../../../../../../../../../packages/saas-vinext/src/actions/completion/browser.ts>) through `createContractAction.onSuccess`. The [adapter tests](<../../../../../../../../../../packages/saas-vinext/src/actions/contract-action.test.ts>) cover completion after commit, refusal and refresh failure isolation. Native HTTP operations never invoke these callbacks.

| Source | Coverage |
| --- | --- |
| [admin-revalidate.ts](admin-revalidate.ts), [test](admin-revalidate.test.ts) | Native API-key source-owner refresh and isolated failures; team detail/list scope comes from the shared framework utility |
| [cms-completion.test.ts](cms-completion.test.ts) | Locale-tree refresh covers removed/renamed public addresses and Admin descendants; read completion and Markdown cache remain untouched |
| [cms-entry-actions.test.ts](cms-entry-actions.test.ts) | Entry mutation/translation results and domain purge warnings |
| [cms-media-actions.test.ts](cms-media-actions.test.ts) | Search resync, row/object ordering, storage refusal and purge outcomes |
| [cms-navigation-actions.test.ts](cms-navigation-actions.test.ts) | Native navigation save and reported purge failure |
| [cms-tag-actions.test.ts](cms-tag-actions.test.ts) | Fresh reads, native tag deletion and purge warning projection |

Domain invalidation is covered by the [CMS cache suite](<../../../../../../../../../../packages/saas-server/src/modules/cms/cache/cms-cache-invalidation.test.ts>). The obsolete page-specific CMS refresh helper was removed when completion moved to the locale layout; callback source owns the current refresh scope.
