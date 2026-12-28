# Native SaaS domains

Each directory owns its business vocabulary, service contracts, rules, repository/storage behavior and native projections. Start at that domain's README and its `index.ts`/`contracts.ts`; select implementation details only for the capability being changed. [Composition](../composition/AGENTS.md) supplies resources and request/task lifetimes.

| Concern | Rule |
| --- | --- |
| Cross-domain work | Consume the owning domain's declared capabilities; keep coordination in application composition. Do not copy policy, persistence queries or financial selectors into a transport handler. |
| Contract/browser consumption | Use pure schemas, values and type-only native interfaces. Do not import service construction, D1, provider SDKs or framework request APIs into a pure declaration's runtime closure. |
| Minimal-consumer type closure | Type-only imports still follow barrel exports during compilation. Session DTOs use [sessions/model.ts](identity/sessions/model.ts); Content types use [contracts.ts](content/contracts.ts), [ports.ts](content/ports.ts) and [file-types.ts](content/file-types.ts); SEO facts use [pages/contracts.ts](seo/pages/contracts.ts). Do not derive public DTOs from I/O factory return types. |
| Product input | Runtime product facts resolve through explicit injected ports or the selected `@xsaas/app/*` projection. Commercial registry constructors accept application definitions; immutable history belongs to the application. |
| Browser identity | [Identity's native reader](identity/auth/session-reader.ts) preserves bearer priority and the admitted [cookie-session scope](identity/auth/cookie-session-scope.ts). Do not invent another current principal or accept a client actor ID as authorization. |
| Composite reads | Share the native basis and selectors. SEO [page selection](seo/pages/directory.ts) and CMS [navigation with entries](cms/navigation/contracts.ts) avoid repeating source reads outside React rendering. |
| Persistence | Repositories own statements and D1 batch semantics. Application schema composition is in `@xsaas/app/db/schema.ts`; generated SQL/snapshots/journal are not a second schema editing surface. |

The accepted [server/data model](../../../../docs/development/application-composition/server-and-data.md) defines the dependency direction. Run task-scoped checks per root [AGENTS](../../../../AGENTS.md#check-scope-and-ownership).
