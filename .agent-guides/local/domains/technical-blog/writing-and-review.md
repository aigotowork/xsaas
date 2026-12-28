---
schema: document
description: Draft, review, publish and maintain a technical article as a coherent supported argument
---

# Write and review the article

Use for drafting, substantial editing, translation and publication. First select the primary form through [expression design](sketches/expression-design.md); review the complete experience, including a demo or video when it carries the explanation. A brief and research notes support the work; they are not the prose structure the reader must see. Source and rendering acceptance follow [repository integration](repository-integration.md).

## Make the argument readable

Start with the consequential question or observable failure in the selected medium. Establish enough of the reader's situation to make the problem recognizable, then show what they will be able to understand or do. A controlled example or a brief demonstration can establish this before extended prose. Avoid generic openings about how quickly technology is changing.

When prose carries the argument, choose a structure that fits the subject. A storyboard or interaction sequence can carry the same causal relationships in other forms:

| Article kind | Useful progression |
| --- | --- |
| Mechanism | Trigger → necessary model → operation → failure boundary → usable rule |
| Design comparison | Shared constraints → plausible alternatives → decisive cases → trade-offs → selection conditions |
| Investigation | Symptom → competing hypotheses → discriminating evidence → cause → repair and limits |
| Migration | Before/after contracts → compatibility states → rollout order → failure/recovery → completion conditions |
| Experiment | Prediction → manipulable model → observation → explanation → transfer to the real system |

These are choices, not mandatory headings. Preserve causal connections: a policy changes which request proceeds; a write order changes which fact survives; a test distinguishes one failure class. A list of tools without those relationships is not an argument.

Introduce each important concept before relying on it. Keep names consistent across prose, diagrams, code and controls. Define technical terms in Chinese and retain a standard English term on first use where it helps precision; avoid repeated awkward translations of familiar API identifiers.

For code, show the smallest slice that exposes the mechanism, including the consequential guard or error path. Label pseudocode. Link native source for complete implementation instead of copying large files that will drift. Explain assumptions and a meaningful input/output or failure trace; do not narrate every syntax line.

Give every diagram and experiment local interpretation: the question, how to read it, the observation and the implication. Put essential definitions near the relevant view. Keep optional derivations, complete traces and secondary cases in local disclosure when the renderer supports it; the main chain must remain understandable without opening everything.

End with a decision rule, boundary or diagnostic the reader can transfer. Explain the remaining trade-off. Trust follows from useful reasoning, reproducible evidence and honest limits; product praise is not a replacement.

## Review the final article against its promise

Use a short evidence-based review. A weighted score alone cannot justify publication; a central unsupported claim cannot be compensated for by beautiful diagrams or fluent prose. For research into scoring, semantic diagnostics and calibration, see the [quality sketches](sketches/README.md); those candidate models are not publication thresholds.

| Dimension | Passing question | Repair when it fails |
| --- | --- | --- |
| Topic and outcome | Can the reader name the concrete decision and use the conclusion elsewhere? | Narrow or reframe; move procedural reference to Docs |
| Argument | Does each substantial section advance the same question? | Remove digressions or give them a separate article |
| Domain model | Are actors, objects, states, boundaries and invariants coherent? | Repair the model before polishing prose |
| Evidence | Can consequential claims be traced to appropriate current sources or actual results? | Research, qualify or remove the claim |
| Challenge | Does the argument confront a plausible alternative and a failure/counterexample? | Add a discriminating case; narrow the conclusion |
| Form and expression | Does the primary form expose the key relationship at a justified reader effort, compared with a plausible alternative? | Reconsider the primary form or observation sequence before adding more prose or media |
| Materials and composition | Do capture, framing, edits, annotations, motion, audio and supporting assets make the intended point clear in the actual viewing context? | Use [materials and composition](sketches/materials-and-composition.md) to fix the scene, emphasis or channel version; raw recording is not the only production option |
| Visual explanation | Do figures answer different questions and preserve causal semantics? | Redesign the view; do not add boxes for decoration |
| Experiment | Can readers reproduce and interpret the contrast, including its limits? | Repair rules/observations or use a simpler static explanation |
| Comprehension | Are prerequisites, terms, units and omitted assumptions visible at the point of need? | Define, relocate or simplify |
| Delivery | Do the actual source, rendering, media playback/alternatives and relevant interactions work in their selected host? | Fix the actual artifact; keep it a draft until required checks pass |
| Maintenance | Is the author, source basis, correction path and refresh trigger discoverable? | Record ownership and the affected dependencies |

Treat these as publication blockers when material to the thesis: fabricated results or citations; a false guarantee; a diagram contradicting the mechanism; essential interactions that cannot render; a conclusion that disappears without JavaScript; leaked private data; or an inaccessible essential control. Minor editorial improvements can remain follow-up work when the reader promise is already met.

## Verify only what the change needs

For a planning-only task, verify the brief, source links, model consistency and feasible delivery path. Report it as design, not a finished article or tested component.

For text-only drafts, check facts, links, heading structure, source metadata and the selected content compiler. For an actual component or renderer change, follow the root check matrix and relevant UI/accessibility guides, including a meaningful browser flow where required. A successful build does not validate the technical thesis; an editorial review does not validate hydration.

In the owning Task, keep actual commands, outcomes, unresolved failures and their scope. Report unrun checks accurately. Do not reset the user's local data, seed their normal environment or mutate paid services to verify an article.

## Publish and maintain honestly

- Use a title and description that promise the specific question actually answered. Do not imply all SaaS systems need the chosen approach.
- Publish under a real editorial identity with an accurate first-publication date. Do not backdate a new article or invent customer experience, traffic, incidents or benchmark history.
- Link related articles by conceptual relationship and Docs for exact usage. Avoid internal-link quotas and repetitive calls to action that interrupt reasoning.
- Preserve meaningful heading anchors and published identity/URLs; use the existing alias/redirect mechanism when moving content.
- Chinese originals are valid independent articles. Create translations only when real translated content exists; maintain equivalent claims, figure labels and experiment feedback. Do not fabricate language coverage through copied or empty pages.
- Give reader-facing interactive controls the appropriate localization path. In this repo, component UI follows catalogs; author-written prose follows the article's locale.
- Record change triggers: framework/runtime upgrade, contract/admission change, persistence predicate change, benchmark setup change or component model change. Recheck the affected claim, not the entire publication by default.
- Correct substantive errors visibly and update dependent views/examples together. Preserve what was originally measured and identify later measurements rather than silently replacing the historical result.

After the first real use, examine actual reader questions and misunderstood decisions. Use that feedback to repair the explanation or the underlying method. Do not claim this guidance has improved comprehension or retention until there is evidence of its use.
