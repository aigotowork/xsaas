# Application maintenance commands

The [selected command dispatcher](../application/command.mjs) invokes these focused maintenance and observation tools. Their native flags remain in each entry; configuration and outputs belong to the chosen app.

| File family | Responsibility |
| --- | --- |
| [billing-bindings-check.ts](billing-bindings-check.ts) | Require explicit app billing selection, then validate catalog/Stripe bindings/history or return before their I/O when unselected |
| [stripe-setup.mjs](stripe-setup.mjs) | Prepare selected Stripe configuration through the existing setup workflow |
| [generate-logo-assets.mjs](generate-logo-assets.mjs) | Derive public logo assets from canonical app geometry |
| [prepare-swagger-ui.mjs](prepare-swagger-ui.mjs) | Copy pinned Swagger assets into selected public output |
| [preview-emails.mjs](preview-emails.mjs) | Render native mail templates for local preview |
| [seo-check.ts](seo-check.ts) | Inspect an exported frozen SEO input without constructing a live product service |
| [measure-ttfb.mjs](measure-ttfb.mjs), [render-metrics-report.mjs](render-metrics-report.mjs) | Observe deployed route latency and render app-scoped deployment history |
| [audit-trace-performance.mjs](audit-trace-performance.mjs), [collect-scenario-telemetry.mjs](collect-scenario-telemetry.mjs), [build-scenario-report.mjs](build-scenario-report.mjs) | Audit trace definitions, collect native scenario observations and derive reports |
| Adjacent tests | Pin command parsing and selected E2E harness/runtime assumptions |

See [application selection](../application/README.md) for invocation and [operations](../operations/README.md) for deployment artifact inspection and metrics recording. The report presentation implementation lives in [metrics-report](../../../../tools/metrics-report/README.md).

`billing:catalog:check` consumes `package.json#xsaas.billingCatalog` through the native context. Missing or malformed declarations fail; explicit `false` means no catalog/binding/history I/O, while `true` retains all published-source, historical-mapping and price-readiness refusals even without credentials or with checkout disabled. Invalid baseline syntax is always refused. Its adjacent native CLI suite keeps the actual selected guard checks and uses disposable copied catalog/Git fixtures for these positive, negative and isolation contracts; no application input is rewritten.
