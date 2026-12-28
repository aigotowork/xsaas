# Fallow Compatibility

This directory maintains disclosed Fallow source patches and application program analysis tools. The root [`.fallowrc.jsonc`](../../../.fallowrc.jsonc) owns analyzer policy; the parent [lint guide](../README.md) owns native inputs. Read [program analysis](../../../docs/engineering-governance/application-program-analysis.md) for selection, repository consumption, history and ESM ambiguity semantics.

The user has [approved separate tool acceptance](../../../docs/development/application-composition/migration-plan.md#已确认的验收拆分2026-11-12); full-program Fallow Complete is no longer a completion promise for product delivery. Findings, no-verdict results and delivery defects remain open tool facts. The dynamic-load proof work is an unreceived tool experiment whose expansion has stopped. Its local/generated fixtures do not establish a passing repository audit or product delivery.

| Path | Responsibility |
| --- | --- |
| [`upstream.json`](upstream.json), `*.patch` | Pin and disclose upstream compatibility changes and direct controls |
| [`build.mjs`](build.mjs), `build.test.mjs` | Verify pinned sources and create the isolated toolchain |
| [`selected.mjs`](selected.mjs), `selected.test.mjs` | Run the native analyzer for one selected application |
| [`programs.mjs`](programs.mjs), [`audit.mjs`](audit.mjs), `audit.test.mjs` | Read each snapshot's real program set and run the native repository gate |
| [`baseline.fixture.mjs`](baseline.fixture.mjs), [`program-matrix.fixture.mjs`](program-matrix.fixture.mjs) | Exercise historical mapping, shared consumption, strict failures and independent graph cycles |
| [`applicability.fixture.mjs`](applicability.fixture.mjs) | Exercise configured membership, native loader contexts, ordinary orphans and execution coverage refusal |
| [`consumer-inputs.mjs`](consumer-inputs.mjs), [`consumer-commands.mjs`](consumer-commands.mjs), [`consumer-invocations.mjs`](consumer-invocations.mjs) | Resolve snapshot calls and shared plans under canonical application or repository roles |
| [`workflow-values.mjs`](workflow-values.mjs), [`workflow-selection.test.mjs`](workflow-selection.test.mjs) | Follow declared selection inputs through native step/job outputs and explicit needs dependencies |
| [`vinext-inputs.mjs`](vinext-inputs.mjs) | Resolve actual Vinext dev/build configs with the installed native argument and precedence rules, without evaluating factories or plugins |
| [`consumer-inputs.fixture.mjs`](consumer-inputs.fixture.mjs), adjacent consumer tests | Exercise actual provider-to-native consumption, role boundaries, overrides, history and missing-loader refusal |
| `local-load-projection.fixture.mjs`, `generated-load-flow.fixture.mjs` (local experiments, omitted from this source delivery) | Retained experimental controls; they require unreceived maintenance features and are outside the default supported toolchain |
| [`fallow-inputs.fixture.mjs`](../fallow-inputs.fixture.mjs) | Exercise native application, framework and schema discovery |

Each snapshot completes native discovery and coverage before repository consumption selects semantic subjects. Programs retain native and refined reports; severity, attribution and completeness stay explicit. Central integration owns execution; repository results are recorded under the separate tool acceptance above. Fixture success does not establish a passing product audit.

Root solution references own the compiler set; `resolve.programContexts` annotates it. The [engineering compiler](../../../tsconfig.engineering.json) has no application namespace or resolver preload. Membership grants neither execution nor usage. Actual command/child plans and reachable loaders supply invocation evidence; generic supervisors do not execute every support file.

Discovery retains dormant configuration candidates and their unused findings. Forwarded or printed paths create no execution obligation. Coverage and graph liveness use separate evidence, including overlapping discovery/runtime declarations.

Explicit Node `--test` inputs expand against their snapshot cwd without running tests. Matched canonical files and command origins enter dependency identity. Unmatched, computed, directory, escaping or symlink inputs refuse analysis; ordinary argv and implicit test discovery supply no credit.

Setup UI and neutral viewer builds share actual HTML input plans. Checkout keeps source and target producers distinct; each snapshot needs its own phase consumer. Discovery runs no builds, servers, Stripe operations, setup functions or tests. The [analysis model](../../../docs/engineering-governance/application-program-analysis.md) owns these contracts and their historical boundaries.

Actual Vinext calls supply the canonical config/default export; its static imports establish exact binding consumption. Adjacent helpers and uninvoked configs receive no credit. Overrides, cwd and application selection remain invocation inputs; unknown or foreign selections refuse analysis.

Release selection follows the real CLI output plan, without evaluating readiness. Conditional `test-loader` inputs require v2 and an executed producer for both test roots and exact export credit. Independently reachable targets cannot activate dormant loaders. Gap diagnostics supply neither usage nor edit permission.

The default provider omits experimental source projections; the strict native protocol still rejects unknown fields. The native reader accepts a v2 `test-loader` only for one literal target and its default binding. Repository coverage and Complete verdicts still require the full official audit. Preserved experiments do not supply the default toolchain.
