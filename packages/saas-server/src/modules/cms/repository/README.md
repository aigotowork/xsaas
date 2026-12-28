# CMS Repo

Owns CMS persistence contracts and their D1/Drizzle implementations. [contracts.ts](contracts.ts) is the sole declaration of repository capabilities; [index.ts](index.ts) exports explicitly typed factories. [Application composition](../../../composition/cms/README.md) chooses primary/replica consistency and injects lazy DB suppliers. Construction performs no I/O.

| File | Responsibility |
| --- | --- |
| [entries.ts](entries.ts) | Entry writes, atomic translation-group rename / tag replacement, revision-fenced publication and version persistence |
| [entry-reads.ts](entry-reads.ts), [read-helpers.ts](read-helpers.ts) | Collection/detail projections, locale coverage, relations and media URL mapping |
| [tags.ts](tags.ts), [tag-reads.ts](tag-reads.ts) | Tag writes, localized labels, counts and associated entries |
| [navigation.ts](navigation.ts) | Navigation records, linked-entry facts and redirect writes |
| [cache.ts](cache.ts) | Unfiltered purge paths, bounded D1 lookups and listing counts |
| [media.ts](media.ts), [media-search.ts](media-search.ts) | Media records, usage relationships and literal-safe SQLite search predicates |
| [search.ts](search.ts) | FTS queries and atomic document replacement batches |
| [content.ts](content.ts), [administration.ts](administration.ts) | Stable content inventory pages and management projections |
| [media-search.test.ts](media-search.test.ts) | Literal, case and wildcard behavior against SQLite |

Contracts use the pure [CMS model](../model/README.md), never DB rows or concrete factory return types. Implementations structurally satisfy the owned entities while retaining dates, nullable fields, JSON and revision counters. Existing schemas own write-input validation; historical output is not revalidated as new input.

[CMS services](../README.md) retain translation-group decisions, publication scheduling, version retention, index normalization, R2 write/delete ordering and independent post-commit cache effects. This module owns query / mapping details, compare-and-set fences and D1 batch boundaries; it does not load request identity, bindings or Service implementations. Reusable test composition is in [application tests](../../../composition/cms/tests/README.md).
