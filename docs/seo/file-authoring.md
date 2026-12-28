# Author Blog and Docs content

> [Document map](../README.md) · [SEO and content](README.md) · [Content source directory](../../apps/starter/content/README.md)

Both collections support CMS content, repository Markdown/MDX, or a combination.
They share the existing public pages, Blog authors/tags/pagination, Docs navigation
and search, metadata, sitemap, and Markdown endpoints. MDX is compiled during the
Vite build; the Worker loads compiled modules without scanning the filesystem.

The template defaults to CMS sources to preserve existing published URLs. The
examples in this directory are drafts and are not published automatically.
Engineering documentation stays in the root `docs/` directory; product content
belongs here. The root separates publishable articles from application implementation
in `src/`; content discovery rejects engineering and source directories.
See the [project structure](../development/structure.md) for ownership.

## Choose sources

[`apps/starter/config/content-sources.ts`](../../apps/starter/config/content-sources.ts) selects sources for each collection.
`FEATURE_CMS_ENABLED` enables the deployed CMS capability, including administration,
APIs, media, and publishing jobs. It does not select or replace content sources.
Source and capability changes require restarting development or rebuilding and
deploying production.

`FEATURE_SEO_INDEXING_ENABLED` is a separate deployment setting. Its preview
default is `false`: pages remain readable, but are noindex and absent from sitemap
even when the collection allows indexing. Opt into indexing explicitly in production.

| Mode | CMS capability | Blog sources | Docs sources |
| --- | --- | --- | --- |
| CMS, the default | `true` | CMS | CMS |
| Files only | `false` | MDX | MDX |
| Different sources per collection | `true` | CMS | MDX |
| Both within a collection | `true` | CMS + MDX, with disjoint slug prefixes | CMS + MDX, with disjoint mounts |

For **files only**, replace `apps/starter/config/content-sources.ts` with:

```ts
import type { ContentConfig } from "../lib/content/index.ts";

export const contentConfig: ContentConfig = {
  collections: {
    blog: {
      enabled: true,
      indexing: "allow",
      sitemap: "include",
      sources: [{ id: "blog-files", kind: "mdx", root: "content/blog" }],
    },
    docs: {
      enabled: true,
      indexing: "allow",
      sitemap: "include",
      sources: [
        { id: "docs-files", kind: "mdx", root: "content/docs", mount: "/docs/guides" },
      ],
    },
  },
};
```

Set `FEATURE_CMS_ENABLED=false` in your deployment configuration, or locally run:

```bash
FEATURE_CMS_ENABLED=false pnpm dev
```

Keeping a CMS source in an enabled collection while disabling CMS is a build error.
Files-only content reads do not need CMS tables or CMS search. The rest of the SaaS,
such as authentication, can still use D1. Disabling CMS retains its stored data.

For **CMS Blog + MDX Docs**, use the files-only configuration above, replace the
Blog sources with `[{ id: "blog-cms", kind: "cms" }]`, and keep
`FEATURE_CMS_ENABLED=true`. Each collection can be selected independently.

For **both sources in the same collection**, replace the respective `sources`
arrays with these disjoint partitions:

```ts
// Blog sources
[
  { id: "blog-cms", kind: "cms", slugPrefix: "news-" },
  { id: "blog-files", kind: "mdx", root: "content/blog", slugPrefix: "guide-" },
]

// Docs sources
[
  { id: "docs-cms", kind: "cms", mount: "/docs/manual" },
  { id: "docs-files", kind: "mdx", root: "content/docs", mount: "/docs/guides" },
]
```

Blog prefixes constrain the **final slug**; they are not prepended automatically.
For example, set `slug: guide-example` in the MDX frontmatter, and give CMS posts
slugs such as `news-release`. Both appear in the same Blog listing. Docs MDX slugs
are relative to their mount, so `slug: example` becomes `/docs/guides/example`.
CMS Docs navigation must already resolve under `/docs/manual`; setting a mount
does not move existing CMS URLs. Plan redirects before changing published paths.

Overlapping partitions fail validation rather than picking a source by order.
An unpartitioned CMS Blog source or a CMS Docs mount at `/docs` must be replaced
before adding another source to that collection. Code Docs routes such as
`/docs/api`, `/docs/authentication`, and `/docs/mcp` remain reserved and available
independently of CMS and the content Docs collection.

## Publish a file

`README.md` (case-insensitive) is reserved for directory orientation at any depth under a content root. The compiler skips it; use another filename for a publishable Markdown article.

1. Select an MDX source as above.
2. Copy [the Blog draft](../../apps/starter/content/blog/en/example.mdx) or [the Docs draft](../../apps/starter/content/docs/en/example.mdx)
   to `<root>/<locale>/<slug>.mdx` (plain `.md` also works).
3. Set a stable `id`, `title`, `description`, and `status: published`. For Blog,
   add a quoted ISO `publishedAt` with the actual publication time, not a future date.
4. Run `pnpm dev`, or `pnpm build` for a production artifact.

With the files-only configuration, the published examples are `/blog/example` and
`/docs/guides/example`. Draft and archived files return 404 and are absent from
public listings, search, and sitemap. Development watches edits, additions, and
deletions under configured roots; production content updates require deployment.

The page renders the frontmatter title as H1. Start body headings at `##`; headings
produce stable anchors and the Docs table of contents. GFM tables, task lists,
fenced code highlighting, and relative `.md`/`.mdx` links are supported. File links
are rewritten to public URLs and their anchors are checked during compilation.

Use the same `id` across real translations under `en/`, `es/`, and `zh/`; each
translation has its own title, description, and body. Slugs may differ by locale.
Docs can fall back to default-language content with fallback SEO treatment; Blog
translations that do not exist return 404. Do not change an existing `id` or source
ID merely to rename a file. For a moved published slug, declare aliases explicitly:

```yaml
aliases:
  - id: previous-guide
    slug: previous-guide
```

Blog author and tag IDs reference optional `<root>/authors.json` and
`<root>/tags.json` registries. See the included [authors](../../apps/starter/content/blog/authors.json) and
[tags](../../apps/starter/content/blog/tags.json); these are public repository profiles, not login accounts.
The Blog draft demonstrates both. Docs files do not accept authors or tags.
When mixing Blog sources, use distinct tag slugs across sources; the same slug
with different CMS/file identities is a conflict rather than an implicit merge.
Images can reference files in `public/` using paths such as `/logo.svg`; external
image hosts require `allowedImageHosts` in the existing Vite `contentFiles` call.

## Use internal components

`Callout` is already registered in
[`FILE_CONTENT_COMPONENTS`](../../packages/saas-server/src/modules/content/mdx/components.tsx), so MDX needs no
import:

```mdx
<Callout>

This **Markdown** note is also included in search and the Markdown representation.

</Callout>
```

Add other shared components to that map to use them by name. Alternatively, allow
an explicit import in the existing `contentFiles` call in
[`vite.config.ts`](../../apps/starter/host/vite.config.ts):

```ts
contentFiles({
  config: contentConfig,
  release: MARKDOWN_BUILD_ID,
  allowedImports: ["@xsaas/saas-client/components/product-demo"],
}),
```

Then a file can use `import { ProductDemo } from "@xsaas/saas-client/components/product-demo"` and
`<ProductDemo />`. Interactive components put `"use client"` in their own module.
MDX files are trusted repository code and are not CMS uploads.

Only ordinary Markdown and the built-in `Callout` currently have complete text
adapters. Custom JSX or expressions must explicitly declare:

```yaml
discovery:
  markdown: unsupported
  search: summary
```

The HTML page still renders; search indexes its title and description. It does not
advertise a complete Markdown alternate, and requesting its `.md` URL returns 406.
For content with complete text, append `.md` to the public URL for Markdown, or
send `Accept: text/markdown` to the page URL. Search, Markdown, and `llms` discovery
can also be disabled independently through frontmatter.

The native [frontmatter and registry schemas](../../packages/saas-server/src/modules/content/schemas) define all
fields and limits. See [the content design](content.md) for provider,
failure, SEO, and verification contracts.
