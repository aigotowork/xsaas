# Shared presentation system

Read [README](README.md) and the affected token/theme/style documentation before changes.

- Select foundational components from [components](components/AGENTS.md), or TipTap infrastructure from [editor](editor/AGENTS.md). CMS workflows belong to [the CMS editor](../../saas-admin/src/features/cms/_components/editor/AGENTS.md).
- Component guides derive from directory .xmeta.yaml, exported declaration @aiusage and TypeScript signatures. Edit those sources and run pnpm design-system:guides; do not edit generated guides. Parent indexes list direct children only.

- Keep one source for each value. Consume semantic tokens; put literals in the owning `*.tokens.css/scss` or `*.theme.css`. Token files may define values, not hide literal styling in ordinary declarations.
- Keep business layout and state with their owner. Shared styles must not import a business page. Keep editor and admin resources behind their existing explicit imports.
- Preserve `--background`, `--primary`, their foreground pairs and other documented Shadcn roles when changing themes. Style and light/dark are independent; use the existing application mode authority.
- Do not author static inline styles or arbitrary-value utilities. Use meaningful classes and scoped semantic aliases. Runtime adapters require a narrow explained exception; legacy debt is not permission to add new sites.
- Use the Sass breakpoint source for media conditions; CSS variables cannot control media-query thresholds.
- Assets and business Storybook have separate owners. Refer to their contracts; do not duplicate their implementations or claim unverified theme support.
