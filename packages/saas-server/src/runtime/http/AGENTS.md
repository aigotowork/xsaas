# HTTP transport maintenance

Start at [README](README.md). Contracts own operation identifiers, native schemas and admission metadata. This layer owns HTTP adaptation; providers and domain services own business behavior.

| Scenario | Read / preserve |
| --- | --- |
| Add or project an operation | [Contracts](../../contracts/AGENTS.md), canonical domain root and pure `contractSource`; selected application generation owns mounts |
| Change OpenAPI tags/security or document metadata | [Pure operation metadata](../../contracts/openapi-metadata.ts), [public document](openapi/README.md), [admin document](admin/README.md); document builders consume pure declarations, never the reverse |
| Change cookie RPC | [RPC adapter](runtime/contracts/browser-rpc-routes.ts), [policy projection](../../contracts/browser-http.ts), [client runtime](../../../../saas-client/src/runtime/browser-http-client.ts) |
| Change request admission | [Request policy](runtime/request-policy.ts), [browser guard](runtime/browser-operation.ts), [operation context](runtime/operation-context.ts) |
| Change error behavior | [Contract error adapter](runtime/contracts/contract-errors.ts), [browser feedback](runtime/contracts/browser-errors.ts), [stable error protocol](../operation/errors.ts) |
| Change framework refresh behavior | [Vinext Actions](../../../../saas-vinext/src/actions/README.md) |

Cookie RPC order: method/path selection → reject authorization header → origin/body admission → capability → cookie identity/verification/live-admin/quota → providers → native schema decoding → native procedure. Native browser REST preserves capability/identity/quota before HTTP policy, so anonymous or bearer-only inspector calls refuse before reading a body; an admitted cookie still cannot send a bearer header. The declared `http.bodyType: "rpc"` identifies RPC preflight. Preserve tighter per-operation body caps and bounded multipart uploads. Cookie identity never borrows bearer scope admission.

HTTP operation dependencies explicitly carry capability/audience guards from trusted composition. Generic policy enforcement never imports default CMS or the typed team-audience refusal implementation. Missing guards fail closed only when the operation declares the corresponding requirement; keep native checks and their ordering in the supplied guard. Use pure session/AdminIdentity declarations instead of type-following service barrels.

Machine problem details own their native reason map independently of selected human catalogs. The shared parameter leaf is `contracts/error-params.ts`; keep ActionError literal/ICU validation at selected throw sites and actual runtime human message requirements supplied by the application.

Run provider construction and procedure execution inside both trusted cookie-session and request-transport scopes. Forward each Set-Cookie separately and merge it into the transport's request headers for immediate native auth reads. Keep authorization memoized for the invocation. Normalize output-validation failures before tracing or serializing them; they can contain newly issued secrets.

Use selected-app generated imports. Browser clients must not import procedures, `use server`, Next or bindings. Domain invalidation stays native; framework completion runs only after committed Actions, using their best-effort `onSuccess` seam. Run task-scoped checks per root [AGENTS](../../../../../AGENTS.md#check-scope-and-ownership).
