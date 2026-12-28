---
schema: document
description: Support technical claims with current sources, discriminating experiments and explicit limits
---

# Research and evidence

Use before making technical claims, publishing diagrams of actual behavior or reporting performance. Research serves the reader's decision; stop when the central argument is supported and the unresolved limits are explicit.

## Keep four kinds of statements distinct

| Kind | Required basis | Reader-facing expression |
| --- | --- | --- |
| Current implementation | Native declaration plus the relevant implementation/assembly path | “In this implementation…” with a resolvable reference |
| Platform or protocol guarantee | Current primary documentation/specification, relevant version and assumptions | “Under these conditions, the platform guarantees…” |
| Observed behavior | Actual procedure, environment, inputs and result | “This run observed…” with its limited scope |
| Proposed or simplified model | Declared assumptions and a reasoned derivation | “The following model omits…” or “A possible design is…” |

Do not infer a platform guarantee from a local mock, a complete feature from a schema, an authorization guarantee from generated clients, or current production behavior from an old acceptance log. A design document may describe intent that the implementation has not reached.

## Trace the claim through its real owner

For a repository case, start at the owning README and native contract. Follow only the path needed for the claim: entry adapter, admission, domain service, persistence or external effect, then relevant tests. Check application composition when injected dependencies determine behavior. Directory names and dependency arrows do not prove runtime order.

For framework and platform claims, use official specifications, release notes or documentation appropriate to the installed version. Record source access dates for changing behavior. Distinguish Next.js APIs, Vinext's implementation and Vite's development behavior; do not generalize a result in one to all three.

Store support in a compact working table, with one row per consequential claim rather than per sentence:

| Claim | Basis and location | Needed challenge | Allowed conclusion |
| --- | --- | --- | --- |
| All selected transports preserve a particular admission rule | Native operation policy, adapter paths and focused rejection tests | A caller that bypasses the usual browser UI | The covered adapters preserve that rule under the tested conditions |
| A batch preserves two related D1 writes | Actual batch composition and real D1 failure behavior | Fail a statement and inspect durable state | Atomicity inside that batch, not across D1 and email |
| A cache is safe for public responses | Admission predicate, key dimensions and response policy | Two requests sharing a key but differing in identity/locale/representation | Safety for the inspected key and admission domain |
| An optimization improves latency | Controlled measurement with comparable workloads | Cold/warm cases, variance and added cost | Improvement in that environment; no universal speedup |

Keep this ledger with the owning article Task or research note. Publish the sources and assumptions that matter to the reader, without copying internal progress logs into the article.

## Choose evidence that could disprove the claim

| Question | Appropriate evidence | Common overclaim |
| --- | --- | --- |
| Does the selector implement an invariant? | Pure decision cases including boundaries | It proves the database cannot race |
| Does a conditional write survive contention? | Real D1 integration and durable result assertions | A mocked Repo call proves atomicity |
| Does a component help explain the model? | Its transition rules, contrasting scenarios and observable outputs | Animation proves the production design correct |
| Does the compiled article work? | Actual configured-source build and browser checks | Markdown syntax or a screenshot proves hydration and interactions |
| Does a rule detect a regression? | An invalid example rejected and a valid alternative accepted | Passing lint proves architecture quality |
| Does the user journey work? | Isolated browser flow through the actual adapter, with meaningful outcomes | Clicking a button or receiving HTTP 200 proves the business effect |

Seek the smallest counterexample that distinguishes the approaches. In a capacity case, two requests reading the same last free slot are more useful than a hundred unrelated happy-path examples. In authorization, use a valid identity targeting an object outside its authority rather than only malformed input.

If an experiment was designed but not run, label it as a proposed procedure. If a check fails, keep the failure and narrow the conclusion. Do not change the expectation merely to obtain a green receipt.

## Measurements and comparisons

For a chart or performance claim, define the metric, units, population, workload, environment, versions, cache state and sampling method. Retain the input data and enough procedure to reproduce the comparison. Include sample count and spread when relevant; avoid presenting a single sample as a distribution or an invented percentile.

Change one explanatory factor at a time unless the article explicitly studies a combined intervention. Report new costs such as bundle size, memory, write amplification, operational complexity or freshness delay alongside the benefit. A comparison should use the same relevant workloads and acceptance criteria for both approaches.

Synthetic chart data and simulated time must be labeled near the figure. A deterministic simulator can demonstrate the consequence of its own rules; it cannot measure Cloudflare latency, establish network delivery guarantees or validate the production SQL.

## Protect correctness and reader trust

- Use fabricated tenants, users and tokens in examples. Remove private endpoints, credentials and customer data from receipts and screenshots.
- Preserve causality when simplifying: identify which checks, writes or events were omitted and whether that changes the guarantee.
- Define terms with overloaded meanings: contract, client, container, session, consistency and idempotency often refer to different boundaries.
- Cite external ideas and adapt their assumptions explicitly. A link to a popular article is not a substitute for inspecting the primary claim.
- Tie time-sensitive statements to a version, date or tested artifact. Avoid brittle inventories of endpoint counts and current test totals unless those quantities are the actual topic.
- When the repo changes concurrently, identify the inspected source state and qualify what remains unverified. Do not treat someone else's historical green run as evidence for the current draft.

Before drafting the conclusion, ask which result would force it to change. If no possible observation can change the thesis, it is probably a preference or a slogan rather than a technical argument.
