---
schema: document
description: Turn engineering questions into a connected, evidence-led technical publication
---

# Develop the editorial argument

Use for topic selection, series design and substantial article planning. The [strategy](../../../../docs/public-site/blog-strategy.md) owns this publication's Chinese topics and sequence; this guide owns the method for evaluating and developing them.

## Define the reader's gain

A Blog article helps a reader understand a mechanism, make a decision or diagnose a class of failures. Docs explain how to use this particular product and maintain its exact interfaces. An article can use implementation details, but its useful conclusion should survive a change of product name or repository layout.

Describe the reader's situation before choosing a title:

| Question | Useful answer | Weak substitute |
| --- | --- | --- |
| Who is making which decision? | A SaaS maintainer choosing where to enforce tenant authorization across HTTP and Actions | Developers interested in modern architecture |
| What can go wrong? | One adapter bypasses the object guard while passing the same input schema | Code becomes less elegant |
| What must they understand first? | Authentication identifies a principal; scope and object permission answer different questions | Familiarity with every tool in the stack |
| What can they do after reading? | Trace admission and object policy separately, then construct an unauthorized cross-tenant case | Appreciate contract-driven design |
| What will this article leave out? | Full OAuth setup and a survey of schema libraries | Everything vaguely outside the title |

Choose one primary reader and learning outcome. Provide small prerequisite explanations for adjacent readers; do not promise to teach beginners and architecture experts everything in the same piece.

## Select a problem, then a topic

Use a concrete trigger: an architectural decision, a reproducible failure, a surprising constraint, a disputed trade-off or a costly migration. A technology name supplies a setting, not an argument.

An adequate topic has:

- A consequential question with at least two plausible approaches.
- A bounded mechanism that can be modeled and examined.
- A source or experiment path capable of supporting the main claim.
- A useful output: a decision table, state model, failure trace, diagnostic method or reproducible experiment.
- A distinct place relative to existing articles; link shared prerequisites rather than reteaching them.

For example, replace “Cloudflare SaaS best practices” with “Two invitations compete for one remaining seat: where must the capacity check live?” The latter exposes a resource invariant, competing requests, a persistence boundary and an observable failure.

Reject or reframe a topic when it only renames Docs, depends on unsupported claims, repeats an existing conclusion, or requires a large visual production whose learning value cannot be stated. Missing evidence can become a focused research question; it must not become invented certainty.

## Build a series around questions that accumulate

The publication needs a stable thesis and several independent directions. Explain how each direction contributes to the thesis and which reader problem each article solves. “Cloudflare”, “Next.js” and “testing” can be tags; they are not sufficient editorial organization.

Connect articles through prerequisites, deeper consequences or a change in scale. Each article must still explain its own problem and conclusion. Do not require readers to finish a numbered course before learning anything useful.

```mermaid
flowchart LR
    Boundary[Where does the responsibility belong?] --> Execution[What happens during one operation?]
    Execution --> Failure[What survives failure or replay?]
    Failure --> Evidence[Which observation supports the guarantee?]
    Evidence --> Evolution[What can change without breaking it?]
    Evolution -->|new boundary question| Boundary
```

This is a progression of reader questions, not an application dependency diagram. Different series can enter it at different points.

## Select the primary form before drafting

Identify the reader's concrete obstacle and the relationship they need to observe, manipulate, compare or check. Select the primary artifact before outlining prose: an event explorer can expose interleaving, a step guide can expose actions and feedback, a video can expose continuous change, and precise text can carry a conditional argument. A small application may carry the core explanation.

For consequential choices, compare plausible forms with a small sketch under the same reader goal and necessary assumptions. Consider visibility of the key relationship, tracking and control effort, ability to revisit, accessibility and production/maintenance cost. Do not assume that a longer argument or a richer medium is better. The [expression research](sketches/expression-design.md) develops this method and its limits.

Record the intended discovery and a short sequence of what the reader sees or does, what changes and why it matters. Draft prose, narration, captions and optional depth around that sequence. An equivalent fallback may use keyframes or a trace; it need not duplicate the entire experience as an essay.

Then choose materials for each part of the experience through [materials and composition](sketches/materials-and-composition.md). A recording is source material; a finished demonstration can combine selected footage, motion, annotations, images, data and audio. Define each asset's role and source, and select only the channel variants actually needed. This is one part of the existing brief, not a separate planning system.

## Develop content through useful intermediate results

| Stage | Work | Leave with | Reconsider when |
| --- | --- | --- | --- |
| Frame | State the reader's decision, triggering case and provisional claim | A short brief with scope and expected learning | The title could describe almost any engineering article |
| Investigate | Read native contracts and representative paths; inspect primary external references where needed | A claim/evidence map and unresolved questions | Sources disagree or only describe a future design |
| Model | Identify actors, objects, boundaries, invariants and meaningful state changes | The minimum views needed to explain the mechanism | A diagram hides the failure on which the claim depends |
| Challenge | Run or design the decisive counterexample and compare plausible approaches | A bounded conclusion with its failure envelope | The result only proves the happy path or mirrors the implementation |
| Design expression | Select the primary form, asset roles and composition; distinguish source material from finished output | An observation/action sequence, form rationale, concise asset plan and any component or storyboard specification | The selected form hides the key relation or adds work without insight |
| Produce | Create the selected explanation with its necessary context, evidence and limits | A coherent draft, storyboard or interactive design appropriate to the selected delivery | Evidence no longer supports the promise or the form impedes understanding |
| Review | Apply editorial, model and relevant technical checks | A supported article with declared limits | The reader cannot reproduce the reasoning |

These are reasoning dependencies, not a mandatory seven-file process. The model identifies the relationship the expression must preserve; form selection happens before a prose outline. Keep a small piece's brief and evidence in its existing Task. Stop at the requested deliverable: planning yields a reviewable brief; production yields the selected artifact; publication additionally needs actual source and rendering checks.

## Design information density

Each section should advance the reader's model through a new relationship, observation, alternative or deduction. Long lists of tools and repeated declarations that something is “important” add length without doing that work.

Choose expression according to the difficulty:

| Reader difficulty | Strong expression |
| --- | --- |
| Keeping several responsibilities separate | Boundary diagram and responsibility table |
| Tracking an operation across time | Sequence with the rejected and partial-failure paths |
| Understanding why two plausible designs differ | Same input and failure schedule applied to both |
| Reasoning about quantities or limits | Defined invariant, worked values and a chart when needed |
| Understanding an evolutionary change | Before/after views with migration order and compatibility conditions |
| Deciding what to apply elsewhere | Trade-off matrix with conditions, costs and exclusions |

Finish by deriving a decision the reader can use in a different system. Express the underlying value through concrete consequences: protecting a tenant, preserving a committed fact, detecting drift early or exposing uncertainty. Avoid a detached marketing paragraph asserting that the platform is trustworthy.
