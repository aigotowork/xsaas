# Analytics administration

`page.tsx` owns platform-admin authorization and safe initial reads. `analytics-screen.tsx` coordinates the URL state: `view=analysis|queries|events`, `scenario=<registry ID>`, `category=<native category>` and `q=<search>`. Event discovery also supports `source=<registry source>` and `wiring=wired|product_extension`. The existing `AdminPage` and console provider own the global shell.

The working layout keeps scenario navigation beside the selected analysis or query on wide screens; narrow screens use a compact selector above the same view. Tabs preserve the scenario. Filters reset selection, an unknown explicit ID remains an explicit empty state, and clearing filters restores the native catalog order. There are no report mutations or background Google calls.

The frame uses a zero-minimum grid track so long localized labels cannot size the entire page. Tags may wrap; the native Tabs overflow navigation and recipe/table scrolling stay inside their own regions. Configuration state, its action, GA resource actions and delivery summaries remain visible. Verbose resource metadata, missing configuration keys and observation limits use local disclosure so the scenario selector stays near the working content.

| Owner | Responsibility |
| --- | --- |
| `_layouts/analytics-frame.tsx` | Status, filters, selection and content slots; responsive placement |
| `_components/analytics-status.tsx` | Configuration readiness, local retained delivery snapshot, authorized resource links |
| `_components/scenario-analysis.tsx` | Population, windows, per-step Within interval, Explore steps, limits and business fallback; copy the displayed recipe |
| `_components/scenario-queries.tsx` | Query intent, endpoint, dimensions/metrics, exact JSON body and clipboard actions |
| `_components/event-contracts.tsx` | Classified event types, filtered metadata counts, exact fields and locally expanded producer scope/source paths |
| `_components/source-coverage.tsx` | Required-producer coverage and scope for scenarios and individual queries; separate automatic tag dependency |
| `presentation.ts` | Pure native catalog discovery, selection and request serialization |

The browser-safe `@/lib/analytics` entry exposes the native scenario/event catalogs, coverage selectors and safe DTO types; the UI never defines a second query catalog or imports a server implementation type. The generated `clientAdminAnalyticsMessages` descriptor selects `Client.Admin.Analytics` prose in en/es/zh. The locale unit pins English semantics and every translated step/query/limit count to the native registry. Any native semantic change must update the corresponding translations.

The event registry owns category, source, required capabilities and source-wiring status, paths and limitation keys. `getAnalyticsEventCoverage`, `getAnalyticsScenarioCoverage` and `getAnalyticsQueryCoverage` derive coverage from those declarations; they do not inspect deployment state or Google data. An individual wired query can coexist with a partially wired scenario. `session_start` is a separate automatic tag dependency. Acquisition describes explicit workspace adoption: automatic personal-workspace bootstrap and product first value are not supplied by that step.

The status block includes a closed setup disclosure for the deployment switch, public Measurement ID, numeric Property ID and Worker-only MP secret, plus manual GA settings, custom dimensions and registry-derived suggested key events and missing producers. It links the existing configuration/resource pages and retains resolver-owned Property actions. It never displays a secret value, creates Google resources, executes a query or constructs an Explore link.

After the existing platform-admin guard, `createApplicationAnalytics().status.get()` returns safe configuration and aggregate diagnostic-retention counts; database failure means unavailable, never zero. The application platform's `getExternalResources()` supplies the unchanged `kind === "analytics"` DTO, including service fallback and missing configuration keys. No Property URL is constructed here. HTTP acceptance never implies GA ingestion.

See [the owning design](<../../../../../docs/analytics/admin-and-ga.md>), [setup guide](<../../../../../docs/analytics/setup.md>) and [task](<../../../../../.controller/analytics/tasks/admin-scenarios.md>) for acceptance boundaries. Existing unit and integration records concern earlier candidates. The 2026-11-03 metadata/setup changes were reviewed in source only: no tests, checks, build or browser observation were run under the current user instruction. Current rendered behavior and real Property collection remain unverified.
