# Native trace performance audit

Evaluates complete Worker invocations against explicit scenario populations and connects bounded browser scenario recordings to proven native invocations. The [local command](../../packages/tooling/src/commands/audit-trace-performance.mjs) consumes exported telemetry and emits a sanitized JSON acceptance report; it performs no cloud calls or credential discovery.

| File | Responsibility |
| --- | --- |
| [contracts.ts](contracts.ts) | Native capture, scenario, canonical projection and report types |
| [telemetry.ts](telemetry.ts) | Raw Cloudflare API envelope/result and canonical projection adapter |
| [audit.ts](audit.ts) | Invocation ancestry, span deduplication, coverage, counts and duration policy |
| [span-tree.ts](span-tree.ts) | Shared native ancestry, binding classification and numeric measurement primitives |
| [scenario-contracts.ts](scenario-contracts.ts) | Private recording, release policy and shared report declarations |
| [scenario-report.ts](scenario-report.ts), [scenario-report-schema.ts](scenario-report-schema.ts) | Pure report builder, shared selection summary, bounded strict imports and reference validation |
| [scenario/](scenario/README.md) | Playwright recorder, readonly collector, exact correlation, private files and synthetic capture inputs |
| [scenario-report.test.ts](scenario-report.test.ts) | Correlation, audit reuse, privacy, unknown totals and invalid report regressions |
| [example-scenario-report.json](example-scenario-report.json), [example-scenario-rich-report.json](example-scenario-rich-report.json) | Safe missing-evidence and rich diagnostic fixtures for viewer and Agent consumers |
| [viewer/](viewer/README.md) | Independent human presentation of the same report contract |
| [audit.test.ts](audit.test.ts) | Negative and compliant fixtures, privacy, streaming and real CLI exit behavior |
| [example-contract.json](example-contract.json), [example-capture.json](example-capture.json) | Artificial executable fixture for local/CI parser and policy regression |
| [example-public-config-contract.json](example-public-config-contract.json), [example-public-config-capture.json](example-public-config-capture.json) | Separate public-config invocation fixture with an operation-scoped D1 budget |

Read the [tracing guide](../../docs/runtime/tracing.md#performance-acceptance) for collection, privacy, budgets, metric meaning and CI integration. Scenario declarations belong to their collecting caller; the example demonstrates policy and proves no live D1 counts. No fixture depends on temporary execution evidence.

For workflow recording, import/export and readonly collection, use the [scenario guide](../../docs/runtime/scenario-observability.md). The viewer consumes the same strict parser and summary; it owns no budget evaluator.
