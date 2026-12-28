# Scenario evidence adapters

Provides page-visible recording, exact native correlation, readonly collection, private local files and the shared summary used by the parent [scenario report](../scenario-report.ts). No adapter changes the application or discovers credentials.

| File | Responsibility |
| --- | --- |
| [scenario-recorder.ts](scenario-recorder.ts) | Bounded Playwright page request/response/finish/failure listeners around existing actions |
| [scenario-correlation.ts](scenario-correlation.ts) | Normalized exact CF-Ray, method/path and uniqueness checks; no timestamp guesses |
| [scenario-collector.ts](scenario-collector.ts) | Explicit bounded native query with injected fetch and projection before persistence |
| [scenario-files.ts](scenario-files.ts) | Bounded regular JSON reads and exclusive mode0600 writes |
| [scenario-summary.ts](scenario-summary.ts) | One invocation-deduplication and unknown-value policy for builder, parser and viewer |
| [scenario.test.ts](scenario.test.ts) | Synthetic request lifecycle, injected native API, file permissions/bounds and CLI regressions |
| [example-browser.json](example-browser.json), [example-capture.json](example-capture.json), [example-policy.json](example-policy.json) | Artificial private-format inputs that generate the parent rich shareable fixture |

Read [scenario observability](../../../docs/runtime/scenario-observability.md) for recorder usage, commands, privacy, sampling and coverage limits. Public report types and strict import remain in the [parent module](../README.md).
