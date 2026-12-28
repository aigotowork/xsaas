# CMS

Owns translated entries, publication/version history, tags, navigation, media, search and cache effects. [contracts.ts](contracts.ts) defines the root capability; [factory.ts](factory.ts) assembles explicit dependencies; [index.ts](index.ts) exposes native entries. Admin entrypoints authorize before acquiring write capabilities.

| Immediate group | Responsibility |
| --- | --- |
| [entry/](entry/README.md), [administration.ts](administration.ts) | Entry reads, edits, versions and administration assembly |
| [publishing/](publishing/README.md) | Revision-fenced scheduled publication and effect reconciliation |
| [tags/](tags/README.md), [tags.ts](tags.ts), [navigation/](navigation/README.md) | Tag operations/localized labels and navigation |
| [media/](media/README.md), [search/](search/README.md) | Media lifecycle/images and search indexing |
| [cache/](cache/README.md), [authors/](authors/README.md) | Cache effects and author changes |
| [content/](content/README.md), [blog/](blog/README.md), [rendering/](rendering/README.md) | Content inventory, blog reads and rendering helpers |
| [translation/](translation/README.md), [icons/](icons/README.md) | Injected translation and remote icon capabilities |
| [model/](model/README.md) | Browser-safe entities, read projections, states and field identities |
| [storage/](storage/README.md) | Canonical content/media/navigation tables and retained FTS5 schema input |
| [configuration/](configuration/README.md), [cms-capability.ts](cms-capability.ts) | Collection interpretation and capability admission |

[Application composition](../../composition/cms/README.md) selects database consistency, storage, AI, scheduler and cache effects. [CMS Repo](repository/README.md) owns the sole persistence contracts and implementations; services import its contracts only as types. Reusable test composition lives in [application tests](../../composition/cms/tests/README.md). Collection declarations live in [project config](../../../../../apps/starter/config/cms-collections.ts), shared input schemas in [schemas](schemas/README.md); the domain does not depend on page-owned declarations.

Read [service composition and effect guarantees](../../../../../docs/admin-console/cms-service.md) before changing publication, media or invalidation; [CMS model](../../../../../docs/admin-console/cms.md) and [client workspace](../../../../../docs/admin-console/client-workspace.md) own editing scenarios. The original [feature plan](../../../../../.controller/cms/history/feature-plan.md) remains historical material.
