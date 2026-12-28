# Site content sources

This directory owns repository articles and product documentation. [Application content code](../../../packages/saas-server/src/modules/content/README.md) owns source-neutral reading; [CMS](../../../packages/saas-server/src/modules/cms/README.md) owns editable content. Engineering documentation stays in root `docs/`.

## Sources and publication

[Content source configuration](../config/content-sources.ts) selects CMS, files or disjoint partitions of both. The default uses CMS; these repository examples are drafts and do not publish automatically. CMS availability and search indexing are separate deployment capabilities.

MDX compiles during the Vite build. The Worker reads compiled modules and does not scan the filesystem. Keeping articles outside `src/` separates publishable content from implementation; the compiler rejects engineering and source directories as content roots.

## Directory ownership

| Path | Responsibility |
| --- | --- |
| `blog/<locale>/` | Blog articles; authors and tags use the collection registries |
| `docs/<locale>/` | Product guides mounted by source configuration |
| `blog/authors.json`, `blog/tags.json` | Repository author/tag identities, separate from login accounts |

Read [file authoring](../../../docs/seo/file-authoring.md) for source selection, frontmatter, translation, links, components and Markdown/search behavior. Native limits and fields live in [content schemas](../../../packages/saas-server/src/modules/content/schemas/frontmatter.ts); source and failure semantics live in [content design](../../../docs/seo/content.md).
