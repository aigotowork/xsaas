# Semantic design assets

Provides purpose-based references for shared icons, editor glyphs, identity marks and artwork. UI components import narrow resource families; the workbench consumes the full inventory. CMS-authored media and user avatars remain business data.

| Entry | Responsibility |
| --- | --- |
| [contracts.ts](contracts.ts) | Semantic bindings, physical sources and explicit theme inputs |
| [resolve.ts](resolve.ts) | Binding/fallback selection and decorative CSS URL projection |
| [asset-view.tsx](asset-view.tsx) | Accessible SVG, image and sprite rendering |
| [catalog.ts](catalog.ts), [index.ts](index.ts) | Initial references and named convenience exports |
| [inventory.ts](inventory.ts) | Complete vector inventory for design tools, outside runtime barrels |
| [families/](families/README.md) | Purpose-based artwork bindings and provenance |
| [vectors/](vectors/README.md) | SVG props/ref and explicit-theme adapters |
| [resolve.test.ts](resolve.test.ts), [asset-view.test.tsx](asset-view.test.tsx) | Resolution and rendering behavior |

Hosts supply the same explicit theme as their CSS system; this module does not own application theme state. Read [bindings, accessibility and consumption](../../../../docs/development/design-assets.md) before adding resources or output adapters. The [workbench](../../../../tools/design-system-workbench/README.md) inspects provenance and fallback without adopting token drafts as asset replacements.

The [original design](../../../../.controller/design-system-assets/design.md), [lint policy](../../../../.controller/design-system-assets/lint-policy.md) and [evidence](../../../../.controller/design-system-assets/README.md) retain their existing process ownership.
