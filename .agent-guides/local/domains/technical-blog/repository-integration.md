---
schema: document
description: Connect the editorial method to the actual CMS, MDX, rendering and testing capabilities
---

# Integrate with this repository

Use before selecting a source, promising a visual feature or implementing article components. This guide records the inspected integration points and routes to their owners. Recheck them before implementation; native source owns exact behavior.

## Current source and renderer boundaries

| Capability | Inspected basis | Authoring consequence |
| --- | --- | --- |
| Default Blog source | [content-sources.ts](../../../../src/config/content-sources.ts) selects CMS | New files in `content/blog/zh/` alone will not appear on the current site |
| Repository content | [content README](../../../../content/README.md), [file authoring](../../../../docs/seo/file-authoring.md) | Files live in root `content/`; production compiles MDX at build time |
| Source mixing | Existing content configuration and partition validation | CMS and files need disjoint final Blog slug prefixes; a prefix does not rename existing URLs |
| Built-in MDX components | [component map](../../../../src/lib/content/mdx/components.tsx) | Only `Callout` is currently registered |
| Explicit component imports | [Vite contentFiles call](../../../../vite.config.ts) and [analyzer](../../../../tools/content/analyze.ts) | The current call provides no `allowedImports`; a component needs deliberate registration or allowlisting |
| Mermaid | MDX analyzer's code-highlighting path; [CMS rendering](../../../../src/lib/cms/rendering/README.md) and [static code block](../../../../src/design-system/editor/nodes/code-block-node/code-block-static-extension.ts) | No Mermaid diagram renderer is wired in these inspected paths; a code fence does not become a diagram |
| CMS body | [CMS rendering](../../../../src/lib/cms/rendering/README.md) produces HTML from editor JSON | Trusted repository MDX imports do not apply to CMS body content |
| Machine text | [MDX analyzer](../../../../tools/content/analyze.ts) and [frontmatter schema](../../../../src/schemas/content/frontmatter.ts) | Custom JSX/expressions do not currently have complete text adapters |

Adding an editorial method changes none of these capabilities. This work does not change content sources, publish sample files or add renderer dependencies.

## Choose a feasible delivery path

| Article need | Candidate path | Required work |
| --- | --- | --- |
| Rich prose, code, supported tables and images | Existing CMS workflow or configured repository files | Use the current source and its supported body format |
| Editable Mermaid model with static visual output | Build-time exported image in a supported source/media path | Select/verify a renderer, retain source, add caption and textual interpretation |
| Inline dynamic Mermaid or article simulator | Trusted MDX component or an explicitly designed CMS extension | Implement rendering, accessibility, failure handling and honest text discovery before promising it |
| Dedicated application, playable game or CodePen-style example | Inline trusted component, independently hosted project or approved iframe/embed boundary | Verify the selected route's embed policy, version relationship, sizing/input behavior and fallback; these are candidates, not inspected existing support |
| Recordings, edited videos, looping media or audio | Assets hosted through a supported content/media path and a selected playback renderer | Inspect the actual source schema, upload/storage/serving path, accepted format and playback/alternative behavior; the existing image path alone does not establish video or audio support |
| Many future custom experiments | First implement the selected article's actual requirement | Do not introduce a generic component platform speculatively |

Prefer keeping the current source for an article that fits it. For a code-rich article requiring MDX, design a disjoint partition and existing URL preservation before changing configuration. Do not silently switch the entire Blog to files, remove current CMS content or enable indexing merely to make a demo visible.

CMS content must not acquire arbitrary React imports or executable scripts. A CMS experiment feature would need a finite typed block/component contract, author controls, public rendering, text projection and trust boundaries. That is separate implementation work, not permission to paste JSX into the editor.

A finite embed block can be an implementation choice for a dedicated project. Its allowed source, parameters and rendering belong to the owning content contract; iframe support should be verified in that actual path. [Executable explanations](sketches/executable-explanations.md) owns the editorial choice between an inline component, independent project and external example. A more ambitious artifact can be justified by the topic without changing the whole Blog source.

## Preserve honest machine representations

The current file compiler fully projects ordinary Markdown and static built-in `Callout` content. Unknown JSX or expressions require the existing explicit policy:

```yaml
discovery:
  markdown: unsupported
  search: summary
```

With that policy, HTML can render but the article does not advertise a complete Markdown alternate; its `.md` request returns 406 and search uses its summary. Adding nearby prose improves human comprehension but does not override the compiler's capability judgment. A future complete adapter must be implemented and verified before declaring complete body text.

Supply a static explanation for diagrams and experiments regardless of the policy. Decide whether the reduced search/Markdown capability is acceptable for the particular article. If it is not, choose static supported media or implement a proper projection rather than weakening the capability check. Use the owning schema for optional discovery choices instead of inventing frontmatter fields.

## Route implementation to the existing owners

- Rendering/navigation changes: [runtime design](../../../../docs/runtime/rendering-and-navigation.md).
- Component/layout choices and localized UI: root [AGENTS](../../../../AGENTS.md), [design system](../../../../docs/development/design-system.md) and [component structure](../../../../docs/engineering-governance/component-structure.md).
- Content compilation: [tools/content](../../../../tools/content/README.md); runtime body loading: [content rendering](../../../../src/lib/content/rendering/README.md).
- CMS schema or block changes: [CMS owner](../../../../src/lib/cms/README.md) and [CMS rendering](../../../../src/lib/cms/rendering/README.md).
- Locale and source metadata: [i18n routing](../../../../docs/i18n/routing.md), [file authoring](../../../../docs/seo/file-authoring.md) and native content schemas.
- Checks and isolated browsers: [testing](../../../../docs/development/testing.md) and [check execution](../../../../scripts/checks/README.md), selected using the root check matrix.

Load article-specific execution only where needed and preserve Worker hot-path boundaries. Select inline client execution or a separate project according to the artifact's needs; server-rendered context can surround either. Dependencies, renderer startup and bundle cost must be measured in the selected delivery path. Follow [interactive experiments](interactive-experiments.md) for model and UI acceptance; do not certify them from a source inventory.
