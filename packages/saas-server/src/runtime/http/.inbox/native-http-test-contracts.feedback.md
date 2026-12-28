---
schema: document
status: active
owner: promo-zulupe
description: Preserve native authentication and complete HTTP paths when API ingress changes.
---

# Native HTTP fixture contracts

Root `unit-checkout-replay-status-root-full-1` ended with 19 failed tests and one collection failure across six files; 6162 passed and 24 were conditionally skipped. Original receipts remain under `/tmp/xsaas-promotion-final-validation-20261101/`. This is a failed full run, independent of the private service architecture branch.

```mermaid
flowchart LR
  Worker --> Gateway[API gateway]
  Gateway --> Auth[Inherited credential revalidation]
  Auth --> Policy[Audience and scope guards]
  Policy --> HTTP[Native oRPC HTTP handler]
  HTTP --> Service[Domain capability]
```

| Boundary | Required fixture behavior |
| --- | --- |
| Inherited credentials | Explicitly provide admission for the fixture's already admitted principal. Native auth/resolver tests retain live revocation and authoritative failures; transport tests must not accidentally call D1 before their policy assertions. |
| Hono and oRPC | Mount at the contract's complete API base path and submit that same full URL. A relative standalone route can match Hono but fail native oRPC path matching. |
| Worker tracing | Observe the selected gateway or Vinext transport separately. Preserve exception propagation, route attributes and checks that the other transport was not called. |
| Server handler loading | Mock the server-only marker explicitly in intentional Node server tests; retain the production marker. |
| Locale routing | The Worker owns every `/api/*` request before Next. Keep the exact App Router segment audit; remove the obsolete `api` exclusion rather than weakening that audit. |

Seven finite source paths were reviewed and applied only to root, with fresh baseline and exact final byte comparison: `root-api-contract-followup-main/main-actual-absorption.json`. All existing policy, feature, secret projection, mutation result and timing assertions remain; CMS tests additionally assert the exact publication call. Production authentication, rate limiting and API ingress are unchanged. The locale exclusion and its owning guide now follow the actual gateway ownership. The six original failing files subsequently passed38/38 in `unit-root-api-contract-followup-main-1` (exit0/12.673s); complete post-change root lint/types/Vinext and all525 unit files subsequently passed (6210 passed,24 conditional skips,0 failures), retained in `refund-event-proof-root-gates-20261102.json`. The fixed Stripe candidate was not changed by this followup.

Current acceptance and subsequent results belong to [the existing integration Task](../../../../../../.controller/promotion/verification/integration.md).


## Native Fetch error media type after full D1

`integration-refund-event-root-full-1` actually failed6/1065 tests across3/100 files (1057 passed,2 conditional skips,324.462s). Four failures retain the required Problem JSON assertion for malformed/empty native bodies and live user/membership403s. Two expectations still assume prefix-wide authentication for an unknown path or unsupported OpenAPI write; current operation-policy routing correctly has no matched bearer policy and returns the API404 problem.

```mermaid
flowchart LR
  Guard[Operation guard] --> Decode[Native decode and validation]
  Decode --> Service[Injected domain procedure]
  Decode --> Problem[Existing contract error mapper]
  Service --> Problem
  Problem --> Object[Standard response object]
  Object --> Fetch[Native Fetch serialization]
  Fetch --> Wrong[Object body resets media type to application/json]
```

The installed `@orpc/standard-server-fetch` `toFetchBody` deletes the supplied media header and assigns application/json to object bodies. A Blob preserves its type but adds file disposition. The bounded correction sends the already mapped JSON as a native ReadableStream, preserving Problem JSON headers without file disposition or reinterpreting success output. Existing code/status/body/requestId, quota headers, policy ordering and value-free errors remain authoritative. Unit cases pin400 decode,403/404 domain refusals,schema validation400,500 output refusal, requestId, no attachment, no private input and ordinary successful JSON. The two unmatched-route D1 expectations follow the existing operation policy; matched bearer401/403 assertions stay unchanged.

Five-path private SOURCE (including the owning API guide): `/tmp/xsaas-promotion-final-validation-20261101/http-problem-media-main`. The first private run retained a module-link startup failure with no cases. With unchanged relative native imports explicitly linked, the original adapter failed6/11 (5 passed); the stream correction passed11/11. Five paths were fresh-baseline checked and applied exactly only to root (`main-actual-absorption.json`). The original three failing real-D1 files then passed130 tests/1 conditional skip (35.470s), preserving every malformed-body and live403 media-type assertion. Complete post-change real D1 passed as integration-http-problem-media-root-full-1 (exit0/283.835s,100 files,1063 passed,2 conditional skips,0 failed); full static gates remain pending. Original complete D1 RED is retained. Architecture r7 receives baseline/final semantics with its injected guards; the fixed Stripe candidate was not changed.
