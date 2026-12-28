# Scenario report viewer

An independent React workspace for importing the foundation's sanitized scenario JSON, selecting an interaction and request, inspecting native spans and exporting that same report for Agents. It uses the existing design tokens and English, Chinese and Spanish tool catalogs. Files stay in browser memory.

| Path | Responsibility |
| --- | --- |
| [scenario-viewer.tsx](scenario-viewer.tsx), [main.tsx](main.tsx), [index.html](index.html) | File lifecycle, appearance controls, run/interaction regions, request/resource tables and coverage |
| [request-details.tsx](request-details.tsx) | Browser provenance, native invocation metrics, SQL/binding measurements and coverage |
| [policy-budgets.tsx](policy-budgets.tsx) | Declared population/identity/scoped budgets beside original audit measurements |
| [span-waterfall.tsx](span-waterfall.tsx), [span-presentation.ts](span-presentation.ts) | Searchable native tree, invocation-relative timeline and span selection; pages of 100 spans |
| [metric.tsx](metric.tsx), [messages.ts](messages.ts), [messages/](messages/README.md) | Explicit unknown values and standalone localized copy |
| [viewer.scss](viewer.scss), [viewer.tokens.scss](viewer.tokens.scss) | Shared theme consumption, local geometry, focus and narrow layout |
| [vite.config.mts](vite.config.mts), [build.mjs](build.mjs) | Isolated host; single-file export from Vite's emitted in-memory chunks/assets with atomic HTML replacement |
| [span-presentation.test.ts](span-presentation.test.ts), [verification/](verification/README.md) | Focused chronology regressions and actual import-to-export UI fixture |

From the repository root:

```sh
pnpm exec vite --config tools/trace-performance/viewer/vite.config.mts
node tools/trace-performance/viewer/build.mjs
node tools/trace-performance/viewer/verification/browser.mjs
```

The dev host uses `http://127.0.0.1:5186`. The optional build produces `dist/scenario-viewer/scenario-viewer.html`, which can be opened directly with no server or application configuration. Build and combined browser acceptance belong to the integration owner; the browser fixture can also target an existing URL or exported HTML as described in its [entry](verification/README.md).

Choose **Import JSON** for a collected `scenario-performance-report`, or **Open sample** for explicitly marked artificial evidence. Imports use the owning [strict parser](../scenario-report-schema.ts) and its 8 MiB limit. An invalid import preserves the open report. Select an interaction, filter requests, select a request, then select a native span; **Entire run** returns to all requests. **Download JSON** preserves the full validated report regardless of the selected filters.

Counts come from the foundation's [shared aggregation](../scenario-report.ts), not a viewer-specific model. Missing or ambiguous attribution leaves totals unknown; linked invocation measurements remain inspectable. Browser requests outside interactions remain selectable. CPU/wall, SQL/binding sums, interval unions, background work, handler return and stream completion retain separate labels. Timeline coordinates belong to each invocation and do not align separate requests. Native codes and coverage limitations remain visible. Optional capture time, environment/release and declared budgets are read from the report; older reports show unavailable values explicitly. Budget measurements retain their audit sample's evidence status.

This tool consumes reports only: it does not record, fetch cloud telemetry, accept credentials or authenticate. Sample/fixture checks establish presentation and interaction behavior, not production tracing completeness; see the [scenario design](../../../docs/runtime/scenario-observability.md).

The native offline builder and repository input analysis share [inputs.mjs](inputs.mjs). It identifies the actual Vite config and HTML source without building, starting a server or invoking plugin hooks. The standalone viewer belongs to the repository engineering program and has no implicit application selection.
