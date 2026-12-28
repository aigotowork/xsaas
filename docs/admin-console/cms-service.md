---
schema: document
description: CMS capability composition and effect guarantees
---

# CMS capability composition and effect guarantees

> [Module entry](../../packages/saas-server/src/modules/cms/README.md) · [Domain guidance](README.md)

CMS owns entry translation groups, publication plans, linear version history, tags,
navigation, media, search indexing and their cache effects. The existing behavior is
described in [the CMS model](cms.md) and
[publication outcomes](../seo/cms.md).

[Contracts](../../packages/saas-server/src/modules/cms/contracts.ts) and the capability contracts below own the exact interfaces.
[createCmsService](../../packages/saas-server/src/modules/cms/factory.ts) assembles an explicit dependency graph and returns
`CmsService`; it selects no database, binding, identity or application provider.
Entrypoints authorize admin operations before obtaining a write capability. The supplied
`assertCmsEnabled` guard preserves deployment refusals before storage access.

| Capability | Native boundary | Concrete I/O |
| --- | --- | --- |
| Entry reads, edits and versions | [contracts](../../packages/saas-server/src/modules/cms/entry/contracts.ts), [ports](../../packages/saas-server/src/modules/cms/repository/contracts.ts) | [entry reads](../../packages/saas-server/src/modules/cms/repository/entry-reads.ts), [entry/version writes](../../packages/saas-server/src/modules/cms/repository/entries.ts) |
| Tags and localized display | [contracts](../../packages/saas-server/src/modules/cms/tags/contracts.ts), [ports](../../packages/saas-server/src/modules/cms/repository/contracts.ts) | [tag reads](../../packages/saas-server/src/modules/cms/repository/tag-reads.ts), [tag writes](../../packages/saas-server/src/modules/cms/repository/tags.ts) |
| Navigation | [contracts](../../packages/saas-server/src/modules/cms/navigation/contracts.ts), [writer](../../packages/saas-server/src/modules/cms/navigation/service.ts) | [navigation store](../../packages/saas-server/src/modules/cms/repository/navigation.ts) |
| Publication | [publisher](../../packages/saas-server/src/modules/cms/entry/publishing.ts), [scheduled selector and consumer](../../packages/saas-server/src/modules/cms/publishing/cms-scheduled-publishing.ts) | Injected `CmsPublishSchedule`, clock and entry store |
| Media and images | [contracts](../../packages/saas-server/src/modules/cms/media/contracts.ts), [service](../../packages/saas-server/src/modules/cms/media/service.ts), [upload](../../packages/saas-server/src/modules/cms/media/upload.ts), [read](../../packages/saas-server/src/modules/cms/media/images.ts) | [media store](../../packages/saas-server/src/modules/cms/repository/media.ts), injected object storage |
| Search | [contracts](../../packages/saas-server/src/modules/cms/search/contracts.ts), [service](../../packages/saas-server/src/modules/cms/search/cms-search.ts) | [D1 search store](../../packages/saas-server/src/modules/cms/repository/search.ts), injected cached reads |
| Cache and authors | [contracts](../../packages/saas-server/src/modules/cms/contracts.ts), [invalidation](../../packages/saas-server/src/modules/cms/cache/cms-cache-invalidation.ts), [author changes](../../packages/saas-server/src/modules/cms/authors/cms-author-cache-invalidation.ts) | [cache reads](../../packages/saas-server/src/modules/cms/repository/cache.ts), injected tag/page/edge/queue effects |
| Content inventory | [contracts](../../packages/saas-server/src/modules/cms/content/contracts.ts), [reader](../../packages/saas-server/src/modules/cms/content/service.ts) | [primary keyset inventory](../../packages/saas-server/src/modules/cms/repository/content.ts) |
| Translation and icons | [translation](../../packages/saas-server/src/modules/cms/translation/index.ts), [icons](../../packages/saas-server/src/modules/cms/icons/contracts.ts) | Injected AI text, HTTP and TTL-bound cache capabilities |

Repo factories accept a required lazy `db()` supplier. No Repo opens a default session.
The application chooses primary versus replica reads and supplies R2, AI, Scheduler,
Markdown and Edge capabilities. See [CMS composition](../../packages/saas-server/src/composition/cms/index.ts) and
its `authoring`, `media`, `reads`, authors and cache composition modules. Module-level remote cache bodies
and React request deduplication remain in [application readers](../../packages/saas-server/src/composition/cms/reads/entry.ts);
mutations are never cached. Image serving has a separate lightweight composition.

The entry identity is `(collection, slug, locale)`; `(collection, slug)` identifies its
translation group. Deleting the default locale removes the group, while deleting a
translation removes its row. Editing or restoring a slug commits the edited row and
the group rename in one D1 batch. Version history appends snapshots after the durable
write and prunes to the existing bound without turning a committed save into a refusal.

Scheduled publication compares the stored revision and scheduled timestamp. A stale
or untokened message does no write; a duplicate reconciles effects without another
revision. Effect failures remain retryable. Editor/API mutation reports keep durable
commit state separate from post-commit effects; an unknown storage result is never
reported as a confirmed commit.

Cache invalidation keeps the order: await KV tag writes, clear navigation memos,
purge HTML and Markdown pages, purge Workers cache, then warm and schedule the delayed
repurge. Media uploads write the object before the row; deletion refuses referenced
media and deletes the row before object cleanup. Alt/dimension changes continue to
update entry bodies, search and affected caches. Translation stays best effort, but
retranslation never marks an unsuccessful fallback as reviewed.

Public pure entrances include [navigation](../../packages/saas-server/src/modules/cms/navigation/index.ts),
[cache tags](../../packages/saas-server/src/modules/cms/cache/index.ts), [TOC rendering helpers](../../packages/saas-server/src/modules/cms/rendering/index.ts) and
[localized tags](../../packages/saas-server/src/modules/cms/tags.ts). [Server cache factories](../../packages/saas-server/src/modules/cms/cache/server.ts),
[publishing](../../packages/saas-server/src/modules/cms/publishing/index.ts), [Content gateway](../../packages/saas-server/src/modules/cms/content/index.ts),
[media](../../packages/saas-server/src/modules/cms/media/index.ts), [authors](../../packages/saas-server/src/modules/cms/authors/index.ts), [translation](../../packages/saas-server/src/modules/cms/translation/index.ts)
and [icons](../../packages/saas-server/src/modules/cms/icons/index.ts) expose their native capabilities. Import token helpers
directly from `search/search-tokens` in client code; route search is server-only.
There are no old-path forwarding modules or initialized default services.

The collection workspace keeps the framework entry in `[[...workspace]]/page.tsx` and
list/new/edit navigation in its client router. Its two read actions authorize first,
then create a fresh application CMS capability for entry, translation and navigation
context. Navigation and tag administration pages use the request-scoped application
composition; their generated message descriptors remain UI-owned. Icon rules live
only in `icons/cms-icon-rules.ts`, including keyed errors and runtime-key translation
at the existing i18n boundary.

The browser-safe [model](../../packages/saas-server/src/modules/cms/model/index.ts) owns entry states, translation field identities, navigation values and public icon projections. Shared authoring inputs live in [CMS schemas](../../packages/saas-server/src/modules/cms/schemas); collection declarations live in [project configuration](../../apps/starter/config/cms-collections.ts). Core modules do not import App Router vocabulary. The original feature plan is retained as [historical material](../../.controller/cms/history/feature-plan.md).
