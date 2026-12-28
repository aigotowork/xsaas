# Contract ownership

Start at [README](README.md). Native operation declarations are the source for every transport. Keep pure declarations independent of server implementations, framework APIs and Cloudflare bindings. Type-only native domain references do not authorize runtime imports.

| Change | Owning source / next read |
| --- | --- |
| Product-independent protocol rules or common config DTOs | [policy.ts](policy.ts), [configuration.ts](configuration.ts); product identity and selection remain explicit application inputs |
| Operation tags or security references | [openapi-metadata.ts](openapi-metadata.ts); pure values/helpers belong here, while selected-app branded document builders remain in HTTP |
| Operation input/output or admission | Existing public/admin/browser declaration and its canonical domain root; reuse its native procedure |
| Cookie HTTP selection | [browser-http.ts](browser-http.ts); bearer policy and cookie admission remain distinct |
| Human error typing or machine error parameters | [action-error.ts](action-error.ts), [error-params.ts](error-params.ts); literal keys/ICU remain selected-app contracts, while serializable parameters and native machine details are app-independent |
| Transport behavior | [HTTP guidance](../runtime/http/AGENTS.md) |
| Framework completion | [Vinext Actions](../../../saas-vinext/src/actions/README.md) |

Each selected domain supplies one pure `contractSource` plus its procedure and provider description. Generate selected-application outputs centrally; never maintain a separate list of browser operations or edit generated modules. Native `type<T>()` preserves static types without runtime validation; use the existing canonical Zod output where one exists.

Operation declarations import tag/security metadata directly from the pure seam, never from HTTP document builders. [openapi.ts](openapi.ts) is the build-time document generator and may consume those builders; it is not a browser contract entry. Scope references in the pure metadata seam remain type-only, preserving the separate public/admin runtime catalogs and publication boundaries.
