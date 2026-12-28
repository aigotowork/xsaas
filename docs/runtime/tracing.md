# Tracing

> [文档地图](../README.md) · [领域入口](README.md)

How the Worker opens custom spans, names them, and records their result. The Workers runtime
already traces each invocation, supported binding calls, and each outbound `fetch`. A custom span adds
the one fact that the runtime cannot know: what the app decided.

`apps/starter/host/wrangler.jsonc` sets `observability.redact_query_string: true`. Cloudflare removes query strings
from request URLs in logs and traces; this protects the Measurement Protocol `api_secret` query
parameter. App code must still omit secret-bearing URLs and fetch errors from its own logs and span
attributes. Verify this setting in the generated deployment config and a dedicated test trace before
enabling analytics in production; local tests do not prove remote redaction.

## One helper

Open a span only with `withSpan` from `packages/saas-cloudflare/src/runtime/trace.ts`. Never call `tracing.enterSpan` from
`cloudflare:workers` directly.

The runtime ends a span when the returned promise settles, but it records no exception on its own.
`withSpan` catches a throw, records it as a span exception, and rethrows it. A direct call to
`enterSpan` skips that step, so a fault shows as a normal span.

## Operation boundaries

`packages/saas-cloudflare/src/observability/operation.ts` owns operation spans, their common attributes and error classification.
The transport adapters call `withOperationSpan`; individual operations do not add tracing middleware.

| Boundary | Adapter | Identity |
| --- | --- | --- |
| REST, SDK/CLI requests and derived MCP tools | `packages/saas-server/src/runtime/http/runtime/operation-trace.ts` | Contract `operationId` |
| Generated Server Actions | `packages/saas-vinext/src/actions/contract-action.ts` → `packages/saas-vinext/src/actions/safe-action.ts` | Contract `operationId` |
| Standalone Server Actions | `packages/saas-vinext/src/actions/safe-action.ts` | Declared `actionName` |
| Internal RSC projections | `resolvePageRead({ operation, read })` in `packages/saas-vinext/src/utils/page-action-result.ts` | Supplied contract's `operationId` |

All use the span name `app.operation` and these attributes:

- `app.operation.id`: the code-declared identity, never a request parameter.
- `app.operation.surface`: `public`, `admin`, or `app` for private browser HTTP and standalone Actions.
- `app.operation.transport`: `api`, `action`, or `rsc`. Derived MCP tools reuse the API adapter;
  their enclosing request has `app.route.kind: mcp` or `admin_mcp`.
- `app.operation.outcome`: `ok`, a stable error code, or `navigation`. A non-contract HTTP response
  without a retained error uses its status class, such as `4xx`.

`ActionError` and `RateLimitError` are expected answers. Navigation signals are also expected and
keep their control flow. Unknown errors record one exception on the operation span and use
`INTERNAL_SERVER_ERROR`. These rules are shared across the adapters.

`packages/saas-server/src/contracts/contract-error.ts` normalizes native oRPC failures before logging or tracing. Output
validation errors discard their cause and returned data. `packages/saas-server/src/runtime/http/runtime/contracts/contract-errors.ts` additionally
maps HTTP field errors. The HTTP adapter retains the normalized error on Hono's request context,
so turning a failure into a problem response preserves its outcome and exception event. Action
and RSC error presentation continues through `resolveServerError`.

The common operation span surrounds admission and execution within each adapter. HTTP credential
authentication and its global rate limit retain their separate spans before operation admission.
Business services still own optional spans for meaningful internal stages; each binding call does
not need a custom wrapper.

## Invocation diagnostics

An API response carries a server-issued `x-request-id`, including on local Workers without `cf-ray`.
Problem responses also carry `requestId` and a finite `phase`. The browser RPC/HTTP client retains
them in the native error and Action feedback; Product read state retains them alongside its localized
message. The id is for correlation in private diagnostics, never a span attribute, authorization fact
or user-supplied command key. Direct error mapping outside an invocation retains the existing
`cf-ray` fallback; request boundaries install the server scope before dispatch.

[`observability/invocation.ts`](../../packages/saas-cloudflare/src/observability/invocation.ts) owns one
invocation-only AsyncLocalStorage value: opaque id, canonical operation/domain strings, finite phase,
monotonic phase totals and a fault-reported flag. It holds no Request, body, Response, session, binding,
promise or global request registry. It complements native `withSpan`, which owns sampled spans and
exception events; OperationContext continues to own authority and request effects. Nested Hono and
provider dispatch retain the scope, while independent native invocations start separate values.

| Boundary | Responsibility / source |
| --- | --- |
| Worker → gateway → generated domain dispatch | Install before lazy acquisition. Canonical generated ingress supplies operation/domain when available; `dispatchContract` marks module acquisition before its existing await. Before the ingress graph is acquired, operation/domain can be absent. |
| `context`, `policy`, `body`, `identity` | HTTP context construction; origin/header policy; existing bounded body admission; capability, live identity and quota respectively. No diagnostic body clone or extra read is added. |
| `provider`, `decode`, `procedure`, `output` | Request providers; native decode/input validation; admitted native procedure; normalized native output-validation failure. Phase marks identify the responsible boundary, not a proven root cause. |
| `error_projection`, `response` | Browser localization/error presentation and Action completion. The problem preserves the original failure phase before localization changes the current phase. |

Success does not emit phase logs. Fixed `Server-Timing` entries such as `app_module;dur=2.1` and
`app_procedure;dur=4.7` expose cumulative handler time per phase on API responses, so successful
acquisition and procedure work can be compared without sampling. Module time is the current
invocation's wait for graph acquisition, including a shared pending loader. It does **not** establish
ESM evaluation time, coldness, import overlap or native resource ownership. Phase totals stop when
the response is returned; they do not measure body consumption or deferred work. Pages and cached
HTML/assets are not stamped with invocation-specific values.

The owning error exit writes at most one `app.invocation.fault` JSON record per invocation,
independent of trace sampling. It contains id, canonical operation/domain if known, phase totals,
error class and at most 12,000 characters of original code stack frames. Error messages, arbitrary
properties and causes are excluded; URL origins/query/fragment are stripped from code locations.
The native span keeps the existing exception policy. Output validation is normalized **before**
either output; the returned secret and validation cause never enter logs, traces or responses.
Expected refusals, navigation and cancellation remain answers/control flow, with no fault log.

The installed oRPC decoder wraps non-oRPC decode failures as `BAD_REQUEST(cause)`. An unknown
native read/I/O cause retains its original identity and 500 outcome; it must not become invalid input
merely because decoding had not reached the procedure. Native schema validation, syntax errors and
malformed serializer envelopes remain value-free 400s. The RPC interceptor observes only whether
the decoder's existing body read completed, without parsing a second envelope or reading again.
A procedure's own SyntaxError remains a fault.

[`browser-diagnostics.ts`](../../packages/saas-client/src/runtime/browser-diagnostics.ts) records
`app.browser.fault` for transport faults/network failures and swallowed Admin route/render failures.
Transport errors carry a reported marker through their native error so the route boundary does not
report them again. Network failure uses `NETWORK_ERROR`; cancellation retains its signal/reason,
and mutations are never automatically retried. Logs omit arbitrary error data, messages and page
URLs. Allowed native chunk and Vite source/cache paths retain file identity and line/column after
origin/query/fragment and absolute worktree prefixes are removed; unknown locations are omitted.

The existing Starter `app-frame.ts` consumes response ids, finite Server-Timing values and browser
diagnostic phase/code locations within its original bounded captures. It neither reads response
bodies nor issues target requests for diagnostics. The original Billing History journey and native
E2E environment own setup/login, D1/build/port, business assertions, budgets and cleanup. Setup
failure is reported separately and cannot prove a target RPC fault. Diagnostic coverage, native500
causality and a repaired user journey require separate evidence; authored controls are not a pass.

### Follow a failing user action

1. Inspect the failing API response in the browser Network panel. Retain its `x-request-id`,
   operation and problem `phase`; do not repeat a mutation merely to obtain another log.
2. For a server fault, find that id in `app.invocation.fault`. Use its phase and original code
   frames to select the owner: acquisition/dispatch, admission/identity, provider, procedure or
   output validation. A `body` frame identifies where a read failed, not where a native resource
   first acquired the wrong request ownership. Expected401/403 responses intentionally have no
   fault record.
3. If API calls succeeded but the view failed, inspect `app.browser.fault` for a transport or
   route/module code location. A reported transport fault keeps its server id; a client-only fault
   has no invented server id. Compare successful Server-Timing values when separating module wait
   from procedure work. A setup failure or a missing trace is not evidence about an unrun operation.

### Native resource ownership

For `Cannot perform I/O on behalf of a different request`, separate three identities: the
HTTP invocation, its logical trace ancestry, and the native I/O owner. A request id, ALS value
or span parent does not establish the third. A `body` stack identifies the access that detected
the mismatch; it does not identify the stream's original allocation or the continuation that
changed ownership.

A known version-specific cause is [workerd#8228](https://github.com/cloudflare/workerd/issues/8228):
V8 Maglev/TurboFan Promise allocation can omit the native request tag. A shared initialization
may then resume a waiter in the wrong context, even though no application Request/body is cached.
Cold-only success does not test this mechanism. The installed Vinext patch backports merged
[vinext#4567](https://github.com/cloudflare/vinext/pull/4567); application lazy loads use the same
`Promise.withResolvers()` following-promise technique. This does not make native I/O resources
shareable or replace creator keepalive. The [native regression](../../packages/tooling/src/build/promise-context.test.mjs)
forces optimization of real loaders and checks each waiting request's distinct body/service I/O;
see [patch ownership](../../patches/README.md) before upgrading. Check applicable upstream fixes
and actual optimized coverage before adding another observation layer.

For the installed workerd1.20261019.1, the
[ownership check](https://github.com/cloudflare/workerd/blob/781048bc05cb205c92e503c1062ef3266ab959b5/src/workerd/io/io-context.c++#L1565)
compares the resource's owning `DeleteQueue` with the current context's queue. Request cloning
can reach that check through native stream tee. Native context addresses alone are not request
lifetime identities: a debugger must distinguish lifetimes/owning queues before associating an
old owner with a current event. Record the exact binary/version and current built graph; do not
infer a historical failing graph from today's source.

The same installed binary supports
[native async tracing](https://github.com/cloudflare/workerd/blob/781048bc05cb205c92e503c1062ef3266ab959b5/docs/async-trace.md):
`--async-trace=<private-file>`, optional `--async-trace-stacks=<frames>` and
`--async-trace-promises`. These are local runtime diagnostics, not Worker application APIs or
extra business spans. Use them through the existing supervised local lifecycle, with a separate
private file per process and the unchanged installed executable. Scope the configuration to the
diagnostic child; preserve the application, body reader, admission and business assertions.

Native traces show contexts, turns, callbacks and I/O waits. They do not expose the failing
IoOwn's owner pointer or guarantee links for asynchronous incoming requests/cross-context Promise
parents. Check the required context's `ctx_end` and attribution counters, plus process `exit` or
missing tail, before drawing a conclusion. Key resource ids by isolate as documented. Zero
attribution counters do not prove the application obeyed resource ownership. Do not join events
to operations by timing/order when a native link is absent, or call module wait time cold ESM
proof. Tracing overhead also makes its timings unsuitable for performance acceptance.

If the real fault needs the native owner, use a matching native debugger at the ownership
mismatch, recording bounded queue/lifetime identities and symbol stacks. Validate that capture
with a separately identified control; a deliberate retained-request error is not a reproduction
of the product defect. Release binaries can lack type/debug information, and architecture-specific
register/offset facts must be re-established for the exact executable. If owner/event identity
is unavailable, report that capability gap rather than adding a JS request registry as a proxy.

Native trace annotations can contain URLs, storage keys, SQL and bindings even when ordinary
application logs are sanitized. Keep raw traces private and bounded; publish only sanitized
findings. A successful original journey without the fault is finite non-reproduction. Stop
unchanged reruns, keep the cause open and continue independent delivery work.

## I/O and distributed tracing

Cloudflare automatically instruments supported D1 queries, KV, R2, Images, Email, Queues and
outbound `fetch` calls. Drizzle uses the D1 binding, so `logger: false` does not disable its runtime
spans. Stripe uses `createFetchHttpClient`, so its HTTP calls use the runtime's fetch spans.
See [supported spans](https://developers.cloudflare.com/workers/observability/traces/spans-and-attributes/).

SDK and CLI calls inherit the receiving API's server spans. The SDK accepts an instrumented
`fetch` through `createApiClient({ fetch })` for callers with their own tracing setup. Workers'
native custom spans do not provide manual parent wiring or automatic trace-context propagation;
independent requests and queue invocations must not be advertised as one connected trace.
See [runtime limitations](https://developers.cloudflare.com/workers/observability/traces/known-limitations/).

Tracing is currently configured with 10% head sampling in `apps/starter/host/wrangler.jsonc`. An absent trace is not
evidence that a request did not run. A local test proves application instrumentation, not remote
ingestion, query-string redaction, or alert delivery.

## Names and attributes

- Name a span `app.<area>.<operation>`. Examples: `app.request`, `app.operation`,
  `app.api.auth`, `app.auth.session.validate`, `app.ratelimit.charge`,
  `app.scheduler.maintenance`, `app.stripe.webhook`.
- Put the span name and the attribute keys in constants at the top of the module.
- Put the result in `app.<area>.outcome`, for example `app.api.auth.outcome`,
  `app.auth.session.outcome`, or `app.scheduler.outcome`.
- Write domain outcome values as a const object of low-cardinality snake_case strings. Common
  operation outcomes use stable error codes instead. Keep each rule in its owning module.
- For HTTP and messaging data, use the OpenTelemetry keys: `http.request.method`,
  `http.response.status_code`, `messaging.destination.name`, and `faas.cron`.

The `app.` prefix keeps app spans apart from runtime spans. One outcome key per area lets a query
group all spans of that area by one field. A trace tool reads the OpenTelemetry keys without a map.

## What an attribute may hold

Keep attribute values low-cardinality. Never put user data, ids, emails, URLs, or error text in an
attribute.

Trace data goes to a different store, with different access and retention rules. A key with many
distinct values also makes a group-by useless. The runtime already records the request URL, so a
copy adds nothing. When a value comes from unvalidated input, change an unknown value to one fixed
value. `toKnownValue` in `packages/saas-server/src/modules/scheduler/worker.ts` maps an unknown job type to `unknown`.

## Answers are not faults

A span exception marks the span as an error in the trace tool. When answers count as errors, the
error rate no longer shows only faults. A refusal, a rate limit, or a redirect is an answer.

When a throw is an answer, pass `isExpected` to `withSpan` and set the outcome attribute.
`withSpan` then records no exception. Examples:

- `packages/saas-cloudflare/src/observability/operation.ts`: redirects, `ActionError` refusals and rate limits.
- `packages/saas-cloudflare/src/runtime/with-rate-limit.ts`: a `RateLimitError`.

Do not return a sentinel value or rethrow outside the span to hide an expected error. Both change
how the code runs only to change the trace, and a caller can miss a sentinel.

When the code catches an error and answers without a throw, set only the outcome. The Stripe
webhook answers a refused signature with a 400 and sets `bad_signature`. Call `recordSpanException`
only for a real fault that does not leave the span as a throw. Examples: the Stripe handler error
that returns a 500, and a Hono error that `next()` turns into `c.res`.

## What an exception records

Attribute values never hold error text, but a recorded exception carries the full error.
`recordSpanException` records the error name, message, and stack. It records a non-`Error` value as
`String(error)`. The full error is the purpose of an exception event: it tells you what failed and
where.

## Parent and child spans

A parent span that dispatches child tasks reports only its own step. Each child span reports `ok`
or `failed`. The paced scheduler claim span reports `skipped_not_claimed` or `dispatched`, and each
task span reports its own result.

A child failure must never make the parent report the success or failure of the child's work.
Otherwise one failed task shows twice, or a parent `ok` hides it.

## `span.isTraced`

Guard with `span.isTraced` only when the attribute costs real work, such as a table scan or a
lookup. A constant attribute needs no guard: on an untraced span, `setAttribute` does nothing.
The runtime does not expose head-sampling decisions through `isTraced` or `traceFlags`; neither
is a reliable way to determine whether this invocation will be stored.

## Tests

Unit tests alias `cloudflare:workers` to `tests/fixtures/cloudflare-workers.ts`
(see `vitest.unit.config.ts`). Its span is untraced, so traced code runs and records nothing.

To assert spans, mock `tracing.enterSpan` in `cloudflare:workers` with a fake span. Spread
`importOriginal()` so that the other exports stay. Then run the real `withSpan`, so the `isExpected`
policy is under test. See `packages/saas-vinext/src/actions/safe-action.test.ts` or `packages/saas-cloudflare/src/runtime/with-rate-limit.test.ts`.

A test that checks only attributes can mock `@xsaas/saas-cloudflare/runtime/trace.ts` with a pass-through `withSpan`. If a test
checks whether an exception is recorded, run the real `withSpan`. A copy of its policy in a mock can
pass while the real policy is wrong.

## Performance acceptance

The maintained [native trace audit](../../tools/trace-performance/README.md) checks finite scenario
populations from local telemetry exports. It performs no cloud calls, loads no `.env` or credentials,
and writes no files. Run the artificial fixture from the repository root with Node 24.5+:

```sh
node packages/tooling/src/commands/audit-trace-performance.mjs \
  --input tools/trace-performance/example-capture.json \
  --contract tools/trace-performance/example-contract.json
```

Use `--input CAPTURE.json --contract SCENARIOS.json` for real evidence. Both paths default to unset;
`TRACE_AUDIT_INPUT` and `TRACE_AUDIT_CONTRACT` supply defaults, overridden by explicit CLI options.
There is no config discovery, prompt or implicit stdin read. Each input must be a regular JSON file
of at most 16 MiB. `--help` describes usage. stdout contains only the JSON report; stderr contains
sanitized input diagnostics. Exit codes are **0** for compliant complete coverage, **1** for an
observed violation, **2** for invalid/unreadable input and **3** for insufficient evidence. An observed
violation keeps exit 1 even when the same capture is also incomplete; inspect `issues` as well.
Interruption leaves no audit-owned files or remote work; rerun the same read-only command.

### Capture and native adapter

[Native declarations](../../tools/trace-performance/contracts.ts) own the exact version 1 interfaces.
`auditTracePerformance({ capture, contract })` validates unknown inputs and returns the report.
`adaptNativeTelemetry(telemetry)` accepts a Cloudflare API envelope (`success`, `result`), a result
(`run`, `events.events`, optional `invocations` indexed by request), or its own canonical projection
(`format: "trace-performance-native-v1"`). Each raw event has `$metadata`, `$workers` and `source`;
`source` may be a JSON object or JSON string. Nested and dotted source attributes are accepted.
Already projected `metadata` / `worker` / `span` rows are also accepted. This is an adapter for native
telemetry, not an OpenTelemetry exporter or a log-text parser. See the
[Cloudflare query reference](https://developers.cloudflare.com/api/resources/workers/subresources/observability/subresources/telemetry/methods/query/).

A capture wraps native telemetry with explicit collector evidence:

```json
{
  "version": 1,
  "collection": {
    "queryStatus": "COMPLETED",
    "truncated": false,
    "headSamplingRate": 0.1,
    "eventLimit": 1000
  },
  "samples": [{
    "traceId": "collector-private-trace-id",
    "requestId": "collector-private-request-id",
    "scenarioId": "dashboard-existing-system-role",
    "complete": true,
    "expectedSpanCount": 18,
    "streamCompleteMs": 240
  }],
  "telemetry": { "result": { "run": { "status": "COMPLETED" }, "events": { "events": [] } } }
}
```

The empty telemetry above illustrates shape and is insufficient evidence. The collector establishes
the scenario's user role, verified/ban state, locale and data population through its real fixture;
these are trusted coverage assertions, not values inferred from telemetry or application user IDs.
`complete` and `expectedSpanCount` must come from a complete invocation export, including deferred
work. Do not mark an arbitrary latest-events page complete. A native query finishing does not prove
that every span was exported. Keep the query bounded, narrow it to the selected invocation and
recollect if its limit is reached. Native reported counts larger than the export, truncation,
unfinished queries, conflicting duplicates, missing roots/parents or span-count mismatches prevent
acceptance. Unknown/unassigned scenarios cannot satisfy the required population.

The adapter joins spans by `(traceId, spanId)` and assigns descendants to the root whose
`$metadata.requestId` identifies the invocation. Repeated exports count once; conflicting versions
are insufficient. Several invocations in one trace remain separate. Repeating a sample for a
pageview does not create another invocation or satisfy a higher sample minimum. Missing CPU/wall,
execution colo, D1 SQL timing or D1 service colo also prevents acceptance. Missing metrics are
`null`, never invented zeros. Zero binding calls is meaningful only with complete export evidence.

`headSamplingRate` records collection policy; it does not estimate missing requests. Every declared
scenario needs its own minimum number of complete invocations. An absent trace or an unsampled
scenario is insufficient; a compliant sample establishes behavior only for its selected population.
The audit cannot independently verify a collector's completeness or fixture-state assertions.

### Scenario budgets

Declare each scenario in a version 1 `scenarios` array with a finite `id`, a concrete `population`,
HTTP `match` (`method`, exact `pathname`, optional `operationId`), `minimumSamples`, `identity`
count range, `d1Budgets`, `featureReads` and `requireStreamCompletion`. The artificial
[scenario fixture](../../tools/trace-performance/example-contract.json) is executable reference syntax.
The HTTP match is a consistency check; it does not prove the collector's role/data assertions.
Use separate scenario IDs for native get-session, browser projection, dashboard/create, custom
roles, provisioning, renewal and cleanup. Do not combine their D1 budgets.

`identity` counts unique `app.auth.session.validate` spans and permits at most one per invocation.
For a normal signed-in application projection, set `min: 1, max: 1`; native get-session itself has
no application projection span and can declare `min: 0, max: 0`. POST read operations must be
explicitly selected; this tool does not apply read-only semantics to arbitrary mutations.

Each D1 budget declares `maxCalls` and `scope: "invocation"` or a selector such as
`{ "spanName": "app.auth.session.validate" }`. A selector may use `spanName` and/or `operationId`;
operation selectors match `app.operation` only. Scoped D1 budgets count binding descendants once,
so legitimate invitation/page reads remain reported without consuming the identity projection cap.
Missing selected scopes are insufficient. Several budgets can cover different stages and the whole
invocation. There is no default whole-site threshold, latency threshold or inferred role allowance.
Keep numeric budgets beside the caller that verifies the native service and fixture population.

`featureReads` applies explicit minimum/maximum counts to named span/operation selectors. It can
reject repeated operation executions without comparing private SQL or binding values. It does not
count several D1 queries inside a single operation. The separate
[public-config fixture](../../tools/trace-performance/example-public-config-contract.json) matches
`GET /api/public-config` and `getPublicConfig`, with both operation-scoped and invocation D1 caps of
one. Its negative test keeps one operation and adds a second D1 read, which violates those budgets.
A missing required read is insufficient, while a count above its maximum is a deterministic violation. Counts
already above a cap still establish a violation in partial evidence; their coverage issues remain
visible. Contract configuration cannot raise the authoritative identity maximum above one.

### Time and geography

The report includes every selected invocation's identity/feature counts, scoped and total D1 calls,
D1 statement count, SQL duration, binding durations, KV calls, CPU/wall and distinct colo codes.
A D1 batch is one binding call; `db.operation.batch.size` supplies its statement count. Missing batch
size leaves statements unknown and evidence insufficient. SQL time sums `cloudflare.d1.response.sql_duration_ms` once per
binding span. Binding time measures span intervals and includes round trips/waiting; subtracting SQL
from it does not isolate network time. Retries remain within their native binding span.

| Field | Meaning |
| --- | --- |
| `handlerResponseMs` | Duration of `app.request`, ending when the handler returns a Response |
| `runtimeSpanMs` | Native invocation root span duration; not treated as body completion |
| `streamCompleteMs` | Independently observed body completion relative to invocation start, supplied by the collector |
| `cpuMs`, `wallMs` | Invocation CPU and elapsed lifetime; wall may include deferred work |
| `bindingSumMs` | Sum of binding intervals, including overlapping and deferred work |
| `activeUnionMs`, `overlapMs` | Union of those intervals and excess overlapping sum |
| `afterHandlerUnionMs` | Binding interval union after handler return; may include streaming and/or background work |
| `executionColos`, D1 `serviceColos`, `ingressColos` | Native execution and D1 service codes, separately from ingress |

Binding sums/union are observed work, not the request's critical path. The audit makes no summed-span
critical-path or cross-region latency claim. Handler elapsed time and separately collected body
completion expose the relevant response boundaries. A required stream observation cannot be
replaced with handler/root/wall duration; without body instrumentation or a collector measurement,
set that field absent and leave streaming acceptance insufficient. A supplied measurement must be
consistent with handler return and invocation wall time. Compare absolute timings only across the
same identity, locale, path, data state and execution/service geography.

### Privacy and CI

The default report contains scenario IDs, ordinal sample numbers, numeric metrics, finite issue
codes and three-letter colo codes. It never emits trace/request/span IDs, paths, URLs/query strings,
SQL, parameters, headers, auth bodies, arbitrary attributes or provider error text. Input errors
also omit payload snippets and filesystem paths. The canonical projection still contains private
correlation IDs and path/operation matching fields; keep it private. Do not store raw telemetry in
the repository or CI artifacts. Publish only the sanitized report. Collection must exclude secrets
before persistence; the audit's projection does not authorize saving an unsafe source export.

CI needs no cloud credentials to run the artificial fixture and the co-located negative unit cases.
`pnpm perf:audit` exposes the local command. Normal CI discovers the audit's co-located tests;
the test-release workflow also selects them and the real D1 identity-count fixture in
`tests/integration/identity-request-reads.test.ts`. The artificial trace fixture checks
adapter/policy behavior, privacy, negative cases and CLI exit semantics; it proves no live D1 counts.
For a real acceptance job, an authorized collector can wrap a bounded native export or actual
integration binding observations in the declared capture, then run this same command. Preserve real
invocation/parent identities and fixture population evidence. Optional cloud collection stays in an
explicitly authorized job; forks retain deterministic fixture coverage, and jobs without real
samples report the real population as unverified rather than passing it from the fixture.
