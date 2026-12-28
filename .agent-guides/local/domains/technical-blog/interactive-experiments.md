---
schema: document
description: Design reproducible article experiments whose interactions expose a technical mechanism
---

# Interactive experiments

Use when changing an input, event order, failure or design choice helps the reader discover the mechanism. A simulator, game or migration explorer may be the primary artifact. Choose the form before drafting prose through [expression design](sketches/expression-design.md). An executable teaching model must preserve the causal rule it claims to demonstrate.

## Decide whether interaction earns its cost

For important topics, a playable or usable artifact can be the core content and justify dedicated development. Identify what the reader gains by operating the mechanism through [executable explanations](sketches/executable-explanations.md). Compare forms for their explanatory value and task fit; production cost informs that choice without automatically selecting the cheapest form.

| Need | Candidate static expression | Value interaction can add |
| --- | --- | --- |
| Compare fixed alternatives | Table and aligned diagrams | The reader needs to vary the conditions selecting an alternative |
| Follow a fixed operation | Sequence diagram | Reordering, pausing or failing a step changes the outcome |
| Understand a threshold | Worked values or plot | The reader needs to explore the boundary and its consequences |
| Learn migration ordering | Staged diagrams | Intermediate mixed states and compatibility need investigation |
| Discover a strategy | Small challenge with a visible objective | The rules, feedback and comparison teach a transferable decision |
| Experience how rules produce feel or behavior | Illustrated trace or recorded demonstration | The reader can actually play/use the design, repeat attempts and connect feedback to implementation choices |

Do not build a generic visualization platform before a real article needs it. Start with an article-specific model and simple controls. Reuse a component after a second actual use establishes a shared concept. Existing design primitives, SVG/HTML and installed libraries precede new dependencies.

## Specify the teaching contract before UI code

Keep this specification in the article brief or owning Task:

| Part | Specify |
| --- | --- |
| Learning question | What can the reader explain or predict after operating it? |
| Scope | Simulation, actual algorithm or real integration; what has been omitted? |
| State and inputs | Entities, initial values, allowed values, event schedule and any seed |
| Transition rules | What one event changes, guards, side effects and relevant invariants |
| Reader actions | Which variable or ordering each control changes |
| Observations | Visible durable state, event trace, rejected operation and invariant result |
| Contrast | A baseline and an alternative under the same relevant inputs |
| Decisive cases | Happy path, distinguishing counterexample, boundary and replay/failure |
| Recovery | Reset, repeat and, when useful, step backward or restore a scenario |
| Static explanation | Initial state, event trace, result and interpretation for readers who do not interact |
| Acceptance and budget | Required checks, selected device, payload/startup work and limits |

Only include controls that answer the learning question. Explain input ranges and metric units. Keep the observed result separate from the interpretation so the component cannot “prove” a conclusion by simply displaying a predetermined success label.

## Worked design: two requests and one free slot

This is a **proposed teaching experiment**, not a measurement or proof of the current Teams implementation.

Question: why does a capacity check before a separate insert admit an unsafe interleaving?

Simplified state: capacity `C = 1`, allocated slots `U = 0`, two independent requests `A` and `B`. The teaching invariant is `0 <= U <= C`. Define these as teaching values; production seat rules may also count pending invitations, expiry and membership liveness.

| Design | Transition rule | Distinguishing schedule |
| --- | --- | --- |
| Check then insert | `read` records a request's eligibility from the current `U`; later `insert` trusts that recorded result | A reads 0; B reads 0; A inserts; B inserts; final U is 2 |
| Atomic conditional allocation | One indivisible event checks `U < C` and, if true, increments U; otherwise it refuses | A allocates; B attempts and is refused; final U is 1 |

Show the two request lanes, each request's saved observation, committed allocation count and an ordered trace. Let readers choose the design, run the unsafe preset, step eligible events and reset. Disable illegal actions with an explanation; do not silently reorder the requested schedule.

The causal contrast is the location of the condition relative to the durable write. It is not “parallel requests are bad.” The simulation cannot establish D1 isolation, correct production SQL, retry semantics or multi-store atomicity. The article must link a separate real D1 test if it claims those properties.

If turned into a game, let the reader try to exceed capacity by choosing interleavings, then compare the same attempt against the conditional design. Score observable invariant violations or explain the outcome; do not reward fast clicking or rely on real timing races.

## Keep model and view separate

Represent the model as explicit state and deterministic transitions where possible. Render the trace, diagram and invariant result from that same state. Do not maintain a second independent business rule inside a visual component.

Use virtual time and an explicit seed when time or randomness is part of the lesson. Provide a fixed counterexample preset. State what a “step” represents; a browser animation frame is not a database transaction. If showing two algorithms, preserve the same workload and failure schedule wherever the algorithms permit it.

Prefer actual pure domain selectors when they are safe to reuse and match the pedagogical scope. A deliberately flawed baseline must be isolated and labeled. Never import server-only services, credentials or production mutation paths into an article widget to make it feel more real.

The content experience supplies the interpretation through the chosen prose, captions, state labels or feedback; the component owns the observable model execution. If the simulator differs from production, maintain that distinction near the component and in its model documentation.

## Accept the component and the explanation

| Area | Required check |
| --- | --- |
| Model semantics | A meaningful counterexample distinguishes the alternatives; boundaries and repeated events follow the stated rules |
| State consistency | Reset and replay reproduce the same initial state and trace; rapid input does not create hidden transitions |
| Understanding | A reader can predict a case, inspect why it happened and state where the analogy stops |
| Accessibility | Named controls, keyboard operation, readable focus, ordered text output and non-color status cues |
| Motion | Step/pause controls where needed; respect reduced motion; no essential information only in animation |
| Mobile and theme | Controls and observations remain usable at narrow widths and in both supported themes |
| Failure and no JavaScript | An equivalent route, such as keyframes and a trace, preserves the central relation and conclusion; it need not duplicate the whole experience as prose |
| Runtime | Relevant production build, hydration and browser paths pass; the experiment loads only where needed |
| Content projection | Search/Markdown claims match the actual adapters and discovery configuration |

Follow the project's existing component, accessibility and browser testing guides when implementing. Test the semantic contrast and user path; avoid tests that only restate a formula or assert the presence of a heading.

Define a budget before selecting a new renderer: required interactions, acceptable extra payload and startup work, maximum visible data, target devices and cleanup behavior. Establish values from the article's needs and measured baseline rather than inventing a publication-wide millisecond promise. Lazy-load expensive optional scenes, stop observers/animation when unused and provide a fallback if rendering fails.

Default to local synthetic data and no side effects. Real integration demonstrations require the task's actual authorization, isolated resources and a bounded procedure. Writing an educational article does not authorize sending mail, charging a subscription or exercising a production tenant.
