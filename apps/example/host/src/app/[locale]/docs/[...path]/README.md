# Published article renderer

[page.tsx](page.tsx) calls the selected native content service for the requested docs path. Missing, draft or unsupported bodies produce the framework's not-found result; served MDX text is loaded through the native body token and rendered with its title.

See the [article route group](../README.md) for ownership. The page consumes publication facts and does not duplicate frontmatter parsing, source enumeration or public admission.
