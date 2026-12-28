---
schema: document
description: Explain boundaries, causality, state and evolution with purposeful diagrams and charts
---

# Visual explanations

Use when a reader needs to reason about structure, time, state, quantities or migration. A diagram carries an explicit model. Its complexity is justified by the question it answers, not by the number of shapes it contains. Rendering support must be checked separately through [repository integration](repository-integration.md).

## Assign each view a question

| Reader question | Suitable view | Required semantics |
| --- | --- | --- |
| Who uses the system and which external parties matter? | C4 system context, expressed with Mermaid flowchart if appropriate | People, system boundary and external systems |
| Where does executable work and data live? | C4 container view | Applications/data stores, responsibilities and communication; a C4 container is not necessarily Docker |
| Which parts collaborate inside one executable unit? | C4 component view | One selected container, internal responsibilities and ports |
| What is derived from what? | Build/generation flow | Source, transformation and artifact; arrows mean derivation |
| What happens during a request? | Sequence diagram | Participants, ordering, guards, effects and consequential failure branches |
| Which transitions are legal? | State diagram plus transition conditions | State meaning, event/guard, durable change and retry outcome |
| Who owns which relationship? | Entity/relationship or typed value table | Identity, cardinality, lifecycle and authority |
| How does a migration preserve service? | Before/after topology plus staged sequence | Compatibility window, transition condition and recovery boundary |
| How do measured quantities differ? | Plot or comparison table | Units, population, data source, scale and uncertainty |

C4 supplies view boundaries and abstraction levels; Mermaid supplies notation and rendering. A folder tree is not a C4 container view. An import graph is not a request sequence. Label the view and its relationship type instead of mixing them in a single “architecture” picture.

## Reveal one model through successive questions

For a complex article, first orient the reader, then reveal the path, then challenge it. Reuse the same names throughout. Each new figure should introduce a useful distinction; do not repeatedly redraw the same boxes.

The following examples form a **conceptual teaching model**, not a statement of this repository's actual admission order or generated tool policy.

### View 1: generated artifacts and shared implementation

Question: which duplication can a shared contract remove, and what still needs implementation?

```mermaid
flowchart TB
    Contract[Operation contract: input, output and policy]
    subgraph Build[Build-time derivation]
        Contract -->|derive| HttpDescription[HTTP description]
        HttpDescription -->|derive| ToolDescription[Tool description]
        HttpDescription -->|generate| Client[Typed client]
    end
    subgraph Runtime[Runtime responsibilities]
        Binding[Contract-bound handler] -->|invoke| Service[Domain service]
        Service -->|persist through| Repo[Persistence port]
    end
    Contract -->|bind and validate| Binding
```

The conclusion is limited: shared declarations reduce independent descriptions. The diagram does not establish that every transport retains authorization, nor that generated artifacts execute domain rules. The next view must address that separate question.

### View 2: rejection and partial failure on one path

Question: which effects are prevented by rejection, and which survive a later failure?

```mermaid
sequenceDiagram
    actor Caller
    participant Entry as Entry adapter
    participant Policy as Admission and domain policy
    participant Store as Durable store
    participant Effect as External effect
    Caller->>Entry: Submit command
    Entry->>Policy: Check principal and requested object
    alt Rejected
        Policy-->>Entry: Stable refusal
        Entry-->>Caller: Protocol-specific error
    else Admitted
        Policy->>Store: Conditional durable write
        Store-->>Policy: Commit result
        Policy->>Effect: Request post-commit effect
        alt Effect succeeds
            Effect-->>Policy: Acknowledged
        else Effect fails
            Note over Store,Effect: Durable fact still exists
        end
        Policy-->>Entry: Result under the declared failure policy
        Entry-->>Caller: Mapped response
    end
```

The external-effect failure policy is deliberately unresolved here. A real article must inspect whether it returns an error, reports pending work, retries durably or only logs. Do not draw a recovery queue that the implementation does not have.

### View 3: a proposed durable-effect lifecycle

Question: what additional state would a design need to make retries explicit?

```mermaid
stateDiagram-v2
    [*] --> Pending: Commit fact and effect intent together
    Pending --> Delivering: Acquire eligible attempt
    Delivering --> Delivered: Record acknowledgment
    Delivering --> Pending: Retryable failure and attempts remain
    Delivering --> NeedsReview: Retry budget exhausted
    Delivered --> Delivered: Duplicate attempt deduplicated
    NeedsReview --> Pending: Authorized retry
```

This is a **proposed design**, with assumptions about atomic intent recording, attempt ownership and receiver deduplication. It does not turn external delivery into exactly-once execution. An article using it must explain the acknowledgment-loss case and the actual idempotency boundary.

## Make every figure interpretable

Introduce the question before the diagram. After it, explain the observation and its design consequence. State scope, omitted detail, the meaning of edges and any exceptional styling near the figure. A graph should remain comprehensible without a preceding page of prose.

Use domain names and explicit edge verbs. Group nodes by responsibility, process or trust boundary only when that grouping matters. A boundary drawn around two stores must not imply they share a transaction. Distinguish derivation, invocation, data flow and deployment in separate views or a clear legend.

Give failure and rejected paths enough space to interpret. For large diagrams, split at a meaningful boundary and link the views with stable names. Choose a mobile reading order; when labels require page-wide zooming, simplify the view or provide an accessible larger version and a nearby textual path.

Use color redundantly with labels, line style or shape. Provide a concise textual equivalent describing the relationships and conclusion; an image's alt text alone may be too short. For interactive diagrams, also follow [experiment accessibility](interactive-experiments.md#accept-the-component-and-the-explanation).

## Mermaid correctness and delivery

- Prefer the established flowchart, sequence, state and ER syntax supported by the selected renderer. Specialized C4 syntax is optional; normal flowcharts can express accurately labeled C4 views.
- Use stable node identifiers and quote labels containing punctuation that the parser could interpret. Keep code and business rules in their canonical source; diagrams project those rules.
- Parse/render diagrams with the actual chosen Mermaid version when shipping them. Inspect labels, edge meaning, light/dark contrast and narrow screens. Source syntax alone does not establish successful rendering.
- Keep Mermaid source editable and traceable when exporting an SVG/PNG. Use the selected public content/media path; engineering notes alone do not publish the asset.
- Treat renderer settings, links, embedded HTML and SVG handling as part of the source trust boundary. CMS user content must not gain arbitrary script execution through a diagram feature.
- If Mermaid rendering is unavailable, retain the model in the brief and select a supported static export or a separately implemented renderer before publication. A fenced `mermaid` block displayed as code is not the promised figure.

## Charts and 2D/3D representations

Use a chart only when quantities carry part of the argument. Apply the [measurement requirements](research-and-evidence.md#measurements-and-comparisons); choose an honest scale, readable units and an adjacent data summary. Avoid decorative dashboards populated with invented benchmark numbers.

Choose 2D first for topology and state. A 3D scene needs a spatial property the reader can investigate, such as a meaningful third variable or a physical structure. For a dependency graph, perspective and occlusion usually hide relationships; adding rotation does not solve that conceptual problem. If 3D adds real value, provide a 2D/table alternative and explain what the third dimension encodes.
