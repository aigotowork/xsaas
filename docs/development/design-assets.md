---
schema: document
description: Semantic asset bindings and rendering
---

# Semantic asset bindings and rendering

> [Module entry](../../packages/ui/src/assets/README.md) · [Domain guidance](../README.md)

Shared presentation assets expose semantic references instead of vendor icon names and file paths. Resource families reuse existing artwork and canonical Logo geometry; experimental artwork is not registered as production assets.

Fixed UI consumers now use purpose-based component exports. Import the narrow family rather than vendor libraries; the exported component and its `.asset` definition share one binding:

```tsx
import { AddIcon } from "@xsaas/ui/assets/families/icons/actions.ts";

<AddIcon className="size-4" aria-hidden />;
<AddIcon theme={theme} className="size-4" aria-hidden />;
const definition = AddIcon.asset;
```

| Entry | Responsibility |
| --- | --- |
| `families/icons/{actions,navigation,feedback,subjects}` | Shared semantic icon roles; named Lucide sources, documented purpose and provenance |
| `families/editor/<category>` | Editor glyph bindings; physical files remain under `editor/icons/` |
| `families/editor/callout` | Static DOM-node adapter for callout meanings, without a React dependency |
| `families/editor/task-list.css` | Canonical checklist mask variable; loaded with list styles for editor and read-only content |
| `families/identity` and `families/identity/locales` | Managed organization and locale markers; preserve their represented identity |
| `families/decoration` | Authored decorative resources such as the headline accent |
| `families/brand` | Product mark; the renderer uses canonical `constants/logo.ts` geometry without site configuration |
| `vectors` | SVG prop/ref adapter and explicit theme selection; it owns no application theme state |
| `inventory` | Full vector catalogue for workbench/docs, including semantic definitions and public import entries; kept out of runtime barrels |

The current component bindings use `default/common` and inherit SVG color from their consumer where appropriate. Omitting `theme` selects the declared default binding. For mode/style-specific resources, the host must pass the same explicit theme used by its CSS system. Setting `data-design-theme` alone does not update a React input. The original explicit resolver remains the contract for custom bindings; this migration does not add a second provider or claim that application-wide theme wiring is complete.

JavaScript is a transport mechanism, not the ownership boundary: a fixed decorative URL stored in a variable is still a design asset. Gallery photos, user avatars, product media and CMS-authored content remain business data. The navigation fallback icon is a design resource; an administrator's selected CMS icon remains content. Third-party identities may have theme-safe variants, but a visual style must not silently replace the organization or locale being represented.

```tsx
import { AssetView, designAssets, resolveAsset } from "@xsaas/ui/assets/index.ts";

const icon = resolveAsset({ asset: designAssets.icon.add, theme: { style: "default", mode: "dark" } });
// The containing button provides its localized accessible name.
<AssetView asset={icon} decorative />;
```

Pass the same explicit `{ style, mode }` used by the owning theme system. This module does not read browser preferences, install a theme provider, mutate CSS or fix hydration. Resolution checks the requested style's same mode, then its explicit `common` binding, followed by the declared fallback style in the same order. It never falls back to the opposite mode. Missing bindings, mismatched resource kinds, invalid image dimensions and invalid sprite crops throw before rendering. `matchedTheme` and the physical source `id` explain which binding was selected.

The reference owns its semantic name, description, kind and bindings. A physical source owns its origin, optional known license, component or URL and image/sprite geometry. Keep these definitions with the resource family when the catalogue grows; the catalogue references them. `common` asserts that one resource supports both modes. Omit `fallbackStyle` when another style must not inherit it, especially for independent brands.

`AssetView` supports SVG components, images with intrinsic dimensions and cropped sprite sheets. The caller must choose `decorative` or supply a localized `label`. A source description is documentation, not an accessible label. Size/layout classes belong to the owning primitive or composition. SVG components retain responsibility for per-instance defs/gradient IDs; the existing Logo already does this. This adapter accepts trusted, authored sources, not arbitrary uploaded SVG markup or HTML.

`assetCssUrl({ source })` projects an image source to a quoted CSS URL for a decorative background/mask. The caller scopes that value to a semantic CSS custom property. It is not valid `img.src` and does not make external SVG inherit page variables. Informative images stay image elements. Responsive `picture`/`srcset`, preload, next/image, email and OG are separate adapters when real consumers need them.

Import the narrower `resolve` and `contracts` modules for non-React output generation. `catalog` and the convenience `index` include initial icon and brand references; `inventory` deliberately loads every registered vector family for design tools. Production consumers keep narrow purpose imports. The brand renderer is configuration-independent; `app/[locale]/_components/site-navigation/logo.tsx` owns only the site wordmark composition. Keep large art families in separate named entry points; do not import a complete gallery into a Worker hot path.

Resource owners also use the vendor's individual icon entrypoints. Importing five identity marks from the Simple Icons package root made development SSR traverse its entire catalogue; production tree shaking does not remove that development-time evaluation cost.

The [shared workbench](../../tools/design-system-workbench/README.md) consumes `inventory` for search, classification, light/dark comparison, provenance and explicit missing/fallback states. Its selected asset is inspection state; token draft files do not silently become asset substitutions.

[System structure, ownership and migration proposal](../../.controller/design-system-assets/design.md) · [isolated example and evidence](../../.controller/design-system-assets/README.md). `pnpm run lint` warns on direct asset sources outside their resource owners; details and limits are recorded in the [lint policy](../../.controller/design-system-assets/lint-policy.md). Warnings do not prove that the application has finished adopting every supported theme variant.
