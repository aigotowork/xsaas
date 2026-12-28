# i18n and locale routing

> [文档地图](../README.md) · [领域入口](README.md)

The rules are in `AGENTS.md`. This page explains the routing boundaries. Use the
[i18n entry](README.md) for the module map and [translation review](translation-review.md)
for generated catalogs and review state.

The repo owns its i18n layer. `use-intl` supplies only the ICU translator and the React hooks.
Everything else — the locale routing, the middleware, and the server API — lives in `packages/i18n/` and `packages/saas-vinext/src/i18n/`.

## One root layout

`apps/<id>/host/src/app/[locale]/layout.tsx` is the only root layout. It renders `RootShell`, builds metadata with
`buildRootMetadata` from `packages/saas-vinext/src/utils/root-metadata.ts`, and takes the locale from the URL segment.
`RootShell` supplies `html lang` and the configured text direction from the locale descriptors.

`app/layout.tsx` must never exist, for two reasons:

- A layout above `[locale]` cannot see the segment, so it cannot set `<html lang>` from the URL.
- A second root layout makes every crossing between the two roots a full document load. That
  tears down the DOM and removes any toast raised just before the navigation.

## Signed-in and public pages

The signed-in app lives under `apps/<id>/host/src/app/[locale]/(app)/`: `(admin)`, `(dashboard)`, `(settings)`,
and the OAuth consent page. Those routes are session-gated and never edge-cached, so they may call
`getLocale`/`getMessages`/`getTranslations` from `@xsaas/saas-vinext/i18n/server.ts`.

A public page takes the locale from its `[locale]` param and passes it to `getTranslator` from
`@xsaas/i18n/translator.ts`. The same function works in the API and MCP handlers, which have no App Router
request scope.

## The locale route

`apps/<id>/host/src/proxy.ts` is a thin adapter over `decideLocaleRoute` in `packages/i18n/src/routing/middleware.ts`. That
function is pure and holds the whole locale route. The proxy runs on every path that
`shouldLocalizePathname` accepts. Its `config.matcher` drops only framework internals.

The order of signals is: the URL prefix, then the locale cookie, then `Accept-Language`, then the
default locale. The default locale is served at the bare path (`/blog`), and every other locale is
prefixed (`/es/blog`).

One URL keeps the default prefix: a card (`opengraph-image`). Vinext builds the `og:image` URL from
the internal `app/[locale]/` path, so a default-locale page names `/en/.../opengraph-image`. A
redirect there would cost every crawler one hop. `isDefaultLocaleCardPathname` in
`packages/i18n/src/locale-prefix.ts` holds the rule. `decideLocaleRoute` serves the card in place, and
`collapseDisabledLocalePrefix` lets it pass.

`resolveRequestLocale` in `packages/i18n/src/routing/resolve-locale.ts` is the one answer to "what locale is this
request". The edge HTML cache calls the same function as the proxy, so the two cannot drift. See
"The gate" in [edge-caching.md](../runtime/edge-caching.md).

A rule that the edge can decide from the URL alone lives in `apps/<id>/host/worker-entrypoint.ts`, not in the
proxy. The one such rule today: with i18n disabled, `collapseDisabledLocalePrefix` redirects a
locale-prefixed URL to its bare path.

## The locale cookie

The cookie records an explicit choice of locale, so only an explicit choice writes it.
`packages/i18n/src/locale-cookie.ts` names the writers. The proxy and the edge HTML cache only read it.

There is a second reason the proxy writes no cookie. Vinext pins any response that carries a
`Set-Cookie` from middleware to `no-store, must-revalidate`. That overwrites the `Cache-Control`
that the route set, which breaks the edge-cached routes in [edge-caching.md](../runtime/edge-caching.md).

### Language switching and navigation cost

`useChangeLocale` first awaits `persistUserLocale`, then calls `enterLocale` to write the device
cookie and navigate to the localized URL. The preference Action writes only a signed-in user's
account row; an anonymous call succeeds without a database write. A refused or failed save is
logged and still permits the switch. Keep the Action ahead of the cookie write: it targets the
old URL, whose default-locale resolution must not observe the new cookie. Starting a save and
immediately unloading the document also gives no guarantee that the preference reaches the server.
`relocalizeHref` changes only the locale prefix; the switch preserves the current query and hash.

`enterLocale` currently uses `window.location.assign`, including when the sign-in hand-off applies
a different account locale. This refreshes the root providers, messages and `<html lang>` together.
It is a conservative implementation, not evidence that a URL locale change inherently requires a
new document. In the installed Vinext 1.3.0, `app-page-segment-plan.js` binds layout identities to
their resolved route parameters and `app-browser-visible-commit.js` checks those identities before
preserving layouts. Sharing the `[locale]` root alone therefore does not prove that soft navigation
retains old messages. A change needs browser observation of root and nested providers, HTML
language/direction, signed-in context, query/hash and history across both default and prefixed URLs.
That behavior has not been reverified in this investigation, so document navigation remains.

Switch latency includes the preference POST, document rendering, resource loading and hydration.
Development route/module compilation can make the first visit much slower than later visits.
A faster repeat request does not establish an HTML cache hit: development HTML is `no-store`, and
signed-in HTML must remain private. Message-resource reuse in the server isolate and immutable
browser asset caching are separate from navigation payload caching. Measure these stages before
attributing a first-visit delay to translation loading.

`router.prefetch` populates the current document's in-memory RSC cache. A following document
navigation discards that cache, so adding it to this switcher would add work without reusing its
payload. Do not add HTML/RSC storage to the asset Service Worker or increase framework stale times
to hide the delay. Reconsider framework prefetch only with a verified soft-navigation path and its
existing authentication, locale, query and invalidation rules.

## Routes outside `app/[locale]/`

Only machine endpoints live outside `app/[locale]/`, such as `/markdown/*` and `/llms.txt`.
Each needs its segment in `NON_LOCALIZED_PATH_SEGMENTS` in `packages/i18n/src/routing/localized-paths.ts`.
Otherwise the proxy rewrites the path to a locale route, and the rewrite returns 404.
`localized-paths.test.ts` walks `apps/<id>/host/src/app/` and fails when a segment is missing.

Two cases need no entry. A path with a dotted final segment (`/robots.txt`, `/docs/llms.txt`) is
never localized. Earlier segments can contain dots in valid page identifiers, such as
`/admin/billing/catalog/entitlements/workspace.projects/1`. `docs` serves both localized pages and
root-level routes, so it is in
`MIXED_LOCALIZATION_PATH_SEGMENTS` instead, and the dotted-segment rule separates the two halves.
All `/api/*` paths enter the Worker-owned [API gateway](../api/internals.md) before Next.
They have no App Router segment. Like `/mcp`, these paths never reach the proxy and do not belong
in `NON_LOCALIZED_PATH_SEGMENTS`.

## Import homes

Four modules own runtime translation and navigation. Generated message descriptors are the
additional payload-free import used to select message properties:

| Import | Use |
| --- | --- |
| `@xsaas/i18n/client.ts` | `useMessages`, `useLocale`, `useFormatter`; `useTranslations` for typed dynamic keys |
| `@xsaas/saas-vinext/i18n/server.ts` | `getLocale`, `getMessages`, `getTranslations` inside an App Router request |
| `@xsaas/i18n/translator.ts` | Explicit-locale `getMessages`/`getTranslator`: public pages, app server code, API, MCP |
| `@xsaas/saas-vinext/i18n/navigation.ts` | `Link`, `redirect`, `useRouter`, `getPathname` |
| `@xsaas/app/generated/i18n/messages.ts` | Generated namespace descriptors and message interfaces; no locale resource imports |

Outside `packages/i18n/` and `packages/saas-vinext/src/i18n/`, only a catalog *type* may come from `use-intl/core` directly. A translator or
a hook must come from one of the four modules above.

`localizedPathname` in `packages/i18n/src/localized-pathname.ts` is the one answer to "which URL serves
this path in this locale". The middleware, the navigation surface, the edge cache, and the sitemap
all call it.

## Message resources and symbols

Messages are authored in `apps/<id>/messages/<locale>/<domain>.json`. Each file retains its logical
namespace envelope: `messages/es/client/common.json` contains `Client.Common`, so moving resources
does not rename message keys. The source locale's resources define the key and literal ICU type
contract; every authored locale must supply the same logical shape. There is no fallback merge of
English strings into another locale.

`pnpm i18n:generate` derives `generated/catalog.d.ts`, `generated/messages.ts`,
`generated/resource-loaders.ts` and the small localized error fallbacks. The loader manifest contains
actual, explicit dynamic imports for each locale and resource. A scoped translator loads only
resources that contain or descend from its namespace; providers use the same selector. Resources
are reused by locale and namespace in the isolate, without storing mutable request locale in a
module variable. Explicit whole-catalog reads and an unscoped translator intentionally load the
complete locale. A broad descriptor also selects its descendant resources; a property call does
not imply individual-message tree shaking.

Use the generated descriptor for the smallest namespace the consumer needs:

```tsx
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientCommonMessages } from "@xsaas/app/generated/i18n/messages.ts";

const msg = useMessages(clientCommonMessages);
msg.moreTags({ count: 3 });
```

For server code without request scope, use the same descriptor with an explicit locale:

```ts
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientCommonMessages } from "@xsaas/app/generated/i18n/messages.ts";

const msg = await getMessages({ locale, module: clientCommonMessages });
msg.cancel();
```

Signed-in App Router code can instead import `getMessages` from `@xsaas/saas-vinext/i18n/server.ts` and pass
`{ module }`; public pages pass their `[locale]` parameter to the explicit-locale entry. Client hooks
accept only `Client.*` descriptors. Generated string properties are callable and expose `.rich`,
`.markup`, `.raw()` and `.has()`. Raw arrays use `.raw()`. Namespace `.format(key, values)` and its
`.rich`, `.markup`, `.raw` and `.has` methods support typed keys selected at runtime. The generated
literal strings reuse use-intl's ICU parameter inference, so numeric inputs need numeric/plural ICU
syntax and rich-text messages need their tag callbacks.

Generation rejects namespace names that collide as exported symbols or resource paths. Authored
`has`, `format`, `rich`, `markup` and `then` keys are reserved by the callable API. An existing
plain, zero-argument `raw` label remains callable; use `.format.raw(key)` for unambiguous raw reads.

When rendering a serialized error with a runtime `messageKey`, use
`translateMessage({ locale, key, params })` from `@xsaas/i18n/translator.ts`, or its request-scoped version
from `@xsaas/saas-vinext/i18n/server.ts`. It selects that key's namespace without loading the entire catalog.
Literal error producers use `ActionError`'s typed key and ICU parameter contract; this display
adapter handles their transported records.

Shared page and OpenGraph metadata readers use `getStaticMetadata({ locale, namespace })`.
Its generated namespace type accepts only paired title/description strings without interpolation
or rich tags, and the runtime returns those two formatted strings from the selected resource.

The root `not-found.tsx` has no locale params and may render independently of the root layout,
including during an Action response. It resolves the request locale with `getLocale` and supplies
its own recovery message scope; it must not rely on the root layout's client provider.

`CLIENT_MESSAGE_SCOPES` records the namespaces each provider supplies. Admin chrome and business
routes have separate scopes. Dashboard chrome, team lists and creation share the base dashboard
scope; the team detail page owns API-key messages, both billing URLs share a billing scope, and
the promotion route supplies only its client hooks' common/error/validation messages. Promotion
labels already rendered or passed by the server do not require a client catalog. The team detail
provider belongs to its page so navigating to team billing does not also serialize API-key copy.
Nested providers replace their parent messages, so every scope must
cover its entire consuming subtree, including shared error/validation hooks. The import-graph scope
test checks both string and descriptor consumers. Property types prove keys and arguments; they
do not prove provider ancestry. Runtime missing-message/format errors produce the localized
unexpected-error fallback and log locale, namespace, key and error code without interpolation data.

Storybook uses its own preview provider and full locale loader. The scope test identifies its
entry files through the host's native discovery and exercises the actual preview loader/decorator
in every locale. These entries do not add namespaces to route payloads; production components
remain checked through the routes that import them.

## Source review and commands

`pnpm i18n:check` checks generated files without writing, then checks exact source text against the
tracked development review ledger. Lint and typecheck run this guard before their existing checks.
Dev and build generate contracts, then run the same guard before starting Vinext. Generation never
acknowledges translations. A source change, new key or outstanding locale review therefore blocks
these entrypoints until an explicit review command records the decision.

Use `pnpm i18n:review accept --key KEY --locale LOCALE` after reviewing that translation. A
meaning-preserving spelling or wording correction uses `correction --key KEY --reason TEXT`,
which retains the reason and carries only acknowledgments that were already current. Removed keys
require explicit `cleanup --key KEY`. The imported initial ledger is not evidence of human language
approval, and no check infers semantic equivalence. The complete workflow and fork behavior are in
[Translation source review](translation-review.md).

Count messages use ICU plural rules where the language requires them. Amounts, periods and units
form complete catalog messages, including rich tags for visual emphasis, so each translation can
control word order. The billing cards reuse the same recurring-price message in rich display and
plain checkout/summary text. Language, display timezone and payment amount units remain separate
concerns; shared formatting helpers keep the deterministic UTC policy and currency conversion.

## Navigation

Every page route is localized, so `redirect`, `Link`, and `useRouter` come from
`@xsaas/saas-vinext/i18n/navigation.ts`. Those versions add the locale prefix that the target needs.

Plain `next/navigation` is correct in three cases:

- The target is in `NON_LOCALIZED_PATH_SEGMENTS`. A locale prefix on one of those paths returns 404.
- `notFound`, which does not depend on the locale.
- A `useRouter` that only calls `refresh()`.

## Which copy is translated

Everything a customer can reach goes through `@xsaas/i18n/client.ts` or `@xsaas/saas-vinext/i18n/server.ts`, with a row in
every locale catalog: marketing, auth, `(app)/(dashboard)`, `(app)/(settings)`, and emails. Shared
components follow the same rule, including the Ant Design admin controls and customer components.

`apps/<id>/host/src/app/[locale]/(app)/(admin)/` follows the URL locale, including navigation, forms and feedback.
Its own message provider scopes admin and CMS copy to staff pages. Machine responses, diagnostic
logs, identifiers and user-authored CMS content retain their original values.
The ban notice email remains a documented exception; see
"The two reasons" in [account-suspension-and-blocklist.md](../identity/suspension-and-blocklist.md).

## Browser resource caching

Business message modules reduce the resources evaluated on the server and serialized to each React provider. The separate browser Service Worker reuses downloaded immutable JS/CSS/font assets; it does not cache the HTML/RSC payloads carrying messages or make authenticated pages available offline. See [Browser asset caching and offline applications](../runtime/browser-asset-cache.md) for automatic integration, cache rules, lifecycle, verification and the additional design required for offline products.
