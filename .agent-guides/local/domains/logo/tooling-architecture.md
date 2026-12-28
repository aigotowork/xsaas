---
schema: document
description: Proposed local-first architecture for logo projects, deterministic presentation, reference browsing, feedback and model adapters
---

# Tooling architecture

This is an implementation design, not a running tool or a set of available commands. Its purpose is to remove repeated layout, export and bookkeeping work while preserving design freedom and source identity. Implement only the selected next slice when the user requests tool development. No model invocation or new logo production is implied by this document.

For interactive tools, first use [collaboration and workbench design](collaboration-and-workbench.md) to identify the user's decision, shared context, complete path and recovery. This document translates that experience into tool responsibilities. A capability list or record editor is not a substitute for that design.

## Current foundation and explicit gaps

| Capability | Current basis | Limit and reuse decision |
| --- | --- | --- |
| Production brand source and export | [logo source](../../../../src/constants/logo.ts), [export implementation](../../../../tools/logo-assets.ts), [generator](../../../../scripts/generate-logo-assets.mjs) | Reuse output ownership and deterministic export ideas; current geometry and assumptions are specific to the configured mark |
| Raster/SVG processing | Existing `sharp` dependency and current generator usage | Reuse installed processing where sufficient; SVG features, fonts and rendering differences still need actual checks |
| Standalone sheet rendering | Prior project experiments produced SVG sheets and rendered PNGs | Demonstrates a manual path, not a maintained renderer API; do not make future tools depend on temporary scripts or historical task directories |
| Local design-system workbench | [existing workbench](../../../../tools/design-system-workbench/README.md) | Reuse proven shell/build conventions after checking its native contracts; its business concerns remain separate |
| Image generation | Environment-dependent image tools and the installed image-generation skill when available | No universal callable capability or API credentials are assumed; follow the actual capability's authorization and fallback rules |
| Style/reference library | [seed vocabulary](style-vocabulary.yaml) | No populated external image corpus, search backend or preference model exists yet |
| Geometric construction and professional editor adapters | Directly authored vector source plus completed source-based tool-use research | No general constraint solver, Illustrator/Inkscape connection, font editor or Blender integration is supplied by this guide |
| Interactive logo workspace | Proposed below | Not implemented, tested or deployed |

## Domain model and ownership

[Records](records.md) owns semantic meanings for design objects, collaborative rounds/plans, feedback, activity inputs/results, durable context and evidence. The vocabulary owns tag IDs. A future native schema must become the exact contract authority; the guides should link it rather than maintaining competing field definitions.

Choose local files as the first persistence boundary: a versioned project document plus referenced assets, scene definitions and exports. Keep design sources separate from generated outputs. Preserve readable versions and stable IDs; feedback pins a source or presentation version. An initial implementation does not need D1, cloud sync, a vector database or an autonomous agent team.

Maintained implementation should live under a selected `tools/logo-design/` scope and command orchestration under `scripts/` only when needed, following repository ownership rules. These are proposed locations; do not create placeholder modules or register commands before implementation. Domain guidance remains here; project evidence and execution state belong in the project's existing task area.

```mermaid
flowchart LR
  Agent[Agent or designer] --> Project[Project document and editable assets]
  Agent --> Craft[Selected editor or construction capability]
  Craft --> Project
  UI[Local workbench] <--> Project
  Project --> Compose[Presentation composition]
  Compose --> Render[Renderer adapters]
  Render --> Output[Boards and exports]
  Project --> Validate[Structural and use-specific checks]
  Library[References and vocabulary] --> UI
  Library --> Agent
  Generate[Optional image or 3D adapters] --> Project
  Agent --> Generate
  UI --> Feedback[Versioned feedback]
  Feedback --> Project
```

The construction/editor capability makes or refines real source under explicit design decisions; it is distinct from presentation layout and rendering. The composition layer does layout, not art direction. The renderer does not choose concepts or mutate master assets. The generation adapter returns attributed outputs; it does not replace an accepted source behind its ID. The workbench edits explicit records and assets through declared operations. Required handoff context cannot exist only in a transient browser view; the actual implementation decides which draft and navigation state is local or durable.

## Minimal service boundaries

These are operation descriptions, not callable endpoints or CLI commands. Native contracts should be small functional interfaces with named input objects, validated at their real I/O boundary.

| Operation | Required input relationship | Output and failure semantics |
| --- | --- | --- |
| Inspect project | Project document and allowed asset root | Capabilities, missing resources and structural diagnostics; no automatic repair writes |
| Restore work context | Project and selected round/branch | Current question, subjects, retained choices, unresolved work and supported drafts; missing state is explicit |
| Record interpretation or plan | Specified feedback revisions, author, round and prior plan where present | Attributed revision and meaningful delta; user statements are preserved |
| Construct or refine source | Design proposition, retained cues, selected source version or new-source intent, explicit geometry/media operations and actual tool capabilities | Editable source version and real derivation; construction overlays remain separate views tied to the source; unsupported editing cannot silently become a raster mockup |
| Compose presentation | Question-specific scene plus exact source versions | Resolved layout/render plan and diagnostics; missing sources remain explicit |
| Render presentation | Resolved plan, renderer capabilities, font/resource policy and output target | Actual files with scene/source versions and diagnostics; unsupported features cannot silently disappear |
| Export asset | Exact asset/variant version, requested format, dimensions and color/alpha intent | New export and provenance; do not overwrite the source by default |
| Record feedback | Stable target/version, user's actual words or selected option, author and intended scope | Recorded feedback revision and actual save result; hypotheses and unsubmitted suggestions remain distinct; unknown targets are rejected or retained as unresolved text |
| Start or inspect activity | Initiating round/plan and fixed brief/source/feedback input snapshot | Actual operation identity/state, results and supported recovery; later intent does not mutate dispatched inputs |
| Search references | Facet filters, text/query and source-use requirements | References with provenance and tag confidence; no inferred rights clearance |
| Generate asset | Role, art brief, inputs/rights, provider capability and explicit resource limits | Attributed outputs or a clear failure; no silent provider/model fallback |

Prefer one actual composition path for GUI and batch rendering. A preview and its exported board should resolve the same scene and source versions. Do not maintain separate hardcoded mark arrays in each interface.

Use one local write path for project state and explicit revision/conflict behavior if the agent and workbench can write concurrently. Preserve feedback and source identity across writes; do not blindly replace the whole project with an older browser copy. Define repeated-write, unknown-outcome and retry semantics for the operations that need them. This obligation does not require an event-sourcing platform or cloud service.

## Making and auxiliary construction

Choose a making path from the actual form and needed editability. Direct SVG/path authoring, a professional vector editor, lettering tools and a three-dimensional source are different capabilities. A Skill that names an application does not establish that its executable, connector or required document is available. The [professional tool research](.sketches/tool-research/report.md) studies specific mechanisms and their prerequisites; it does not install a production adapter.

| Design need | Useful capability | Source and responsibility |
| --- | --- | --- |
| Shared radii, aligned axes, repeated bands or tangency | Named geometric parameters, constraints and explicit path/Boolean operations | Keep parameters and rules with the actual editable source; the agent chooses why those relations serve the form |
| Animal contour or custom lettering | Node/handle editing, controlled joins, outline/spacing tools and local optical changes | Preserve the source skeleton and intentional departures from a grid; do not force every contour into circles |
| Related identifiers generated by a rule | A small parameterized construction or shape grammar suited to the project | Generated variants retain their rule and parameter basis; different parameters need not represent different concepts |
| Metal, relief or other dimensional expression | Appropriate curve/mesh operations, edge profile, material, lighting and camera control | The three-dimensional source and image expression have their own asset roles and remain linked to the chosen identity source |
| Construction explanation | A source-derived overlay of actual centers, curves, axes or constraints | An overlay is a view, not extra artwork silently merged into the exported logo |

Use the simplest real representation that supports the task. An inline SVG or a native editor file may be sufficient; do not introduce a universal geometry language or parametric engine before a concrete need. If a repeated radius changes, derive its dependent pieces from the same source value instead of editing a decorative overlay separately. Preserve optical adjustments as deliberate source edits, with enough basis to understand why the final outline differs.

Keep the tool's operation separate from the aesthetic hypothesis. A Boolean union can execute exactly and still produce an awkward junction; an aligned grid can still look unbalanced. The construction path should let the agent change the relevant source relationship and return a new version to the existing comparison/feedback loop. Merely exporting another image or changing a style label does not establish editable craft.

A tool's operation name or success message is not the resulting geometry. A Boolean operation must leave a real boundary or a supported live Boolean expression with an actual evaluator; metadata naming the operation and a placeholder path do not provide that capability. Keep source operands recoverable when the making route is destructive, and distinguish a native editable construction from an export that has actually resolved it.

For a native editor or Blender adapter, address the intended document/object and source version explicitly. Account for the host's mode, current selection, unsaved work and version-dependent API where relevant. A script that acts on whichever document happens to be active is not a safe substitute for the workbench's selected asset. Preserve the editable native result and link its exports through the existing asset records.

## Presentation scenes

Represent a scene as its design question, asset references, view roles and layout/theme/size parameters. Keep exact mark geometry in source files. A scene can request a contact sheet, a refinement comparison, a geometry walkthrough, a size ladder, a material study or an application panel.

A view resolves an actual asset or explicitly proposed/missing variant. It may render a crop or background treatment, but cannot silently substitute a different master. A requested “single ink” view needs a real single-ink asset or an explicit conversion with known limitations. The renderer must not assume every complex illustration can be made single-color by setting one fill.

Layouts should support optical scale normalization as an explicit policy, not a hidden change to geometry. Provide a source-sized view alongside adjustments when it matters. Distinguish CSS/display size, raster dimensions and device scale. Return the actual parameters so labels are truthful even when a board is enlarged or embedded in chat.

Provide concise textual metadata, candidate IDs and alternatives with the visual output. PNG/SVG/PDF are possible delivery targets; choose a first supported set rather than promising all of them. Font shaping and outlining require an explicit capability and license-aware policy; plain text in SVG is not a guaranteed portable outlined wordmark.

## Asset and rendering boundary

Treat imported SVG, fonts and reference media as content. Resolve only declared local resources. Disable active scripts, unexpected network fetches and external resource execution in a rendering/import path; isolate or reject unsupported content. Generated outputs can also contain dependencies and must pass the same boundary.

Preserve alpha, intended bounds, color intent and required definitions. Namespace IDs when composing multiple SVGs without editing the canonical source. Detect clipping, absent images/fonts and unsupported filter behavior where the chosen renderer can report it; do not mark a file successful merely because an output path exists.

Write completed output to a new target or replace generated exports atomically after successful rendering. Preserve the last usable result on failure. Cache by actual source/version and scene parameters when caching is justified; do not introduce digest receipts or cache infrastructure as the first task.

Structural diagnostics should name the asset and affected view. A visual-quality heuristic is advisory unless an objective requirement and reliable check support enforcement. “Too detailed” is not a global error.

Keep check execution, findings and readiness decisions distinct. A successful audit process may still report failed requirements or advisory issues; consumers must use its documented result contract rather than treat exit 0 as “production ready.” Give findings a rule/subject, observed evidence and actual consequence for the selected use. Do not combine arbitrary contour, contrast and metadata deductions into a universal quality score. The [studied SVG tools](.sketches/skill-research/report.md) illustrate why this boundary matters; none of their scripts is installed as maintained infrastructure here.

## Workbench experience

Derive information architecture from the tasks in [collaboration and workbench design](collaboration-and-workbench.md), rather than giving every backend record a page. Keep a dominant working region, relevant subjects/baselines and local actions together. Chat, reference browsing, canvas and history share target/version identity. A useful initial end-to-end flow is:

`restore a round → compare exact versions → express scoped preferences → agent forms a next-round brief → run a declared activity → compare actual results → retain, correct or branch`

Use the [conversation method](conversation-and-guidance.md) to connect phases and the [feedback vocabulary](feedback-vocabulary.yaml) for selectable reactions, retention scopes and change prompts. Display phase-relevant groups with search or local disclosure for the full set. Keep observed descriptors, likes/dislikes and requested changes distinct. Agent-suggested labels remain proposals until the user submits them; preselection and elapsed time do not submit feedback. Preserve an explicit editable next-round brief that the agent can consume.

Keep the current question, baseline, target versions and feedback available through that path. Declare which controls save immediately, which retain drafts and when an activity includes the submitted feedback. Distinguish save state, execution state, asset availability, evidence and design choice. Results return to their initiating round/plan; new opinions remain traceable even if they arrived during execution. A whole-workspace spinner must not prevent independent comparison or annotation.

Make changes reversible. Support keyboard navigation, focus visibility, textual names, zoom and touch access. Liked/rejected/uncertain states need more than color. At narrow widths preserve comparison subjects, draft input and return focus through appropriate paired views or local disclosure. A workbench test must verify these interactions and restoration, not just save a screenshot.

Do not hide major source changes inside style sliders. Parameters can explore a candidate, but promoting an exploration to a source version must retain its relationship and decision. The agent should receive a compact context export of the selected versions, explicit constraints, feedback and unresolved choices; not only a rendered screenshot.

The local workbench should not need model credentials to browse or render existing projects. Keep generation optional and show costs/resources before committing a provider request where required by the actual session and tooling rules. The design loop can continue through research or local craft when a capability is absent. Do not add repetitive permission gates to already authorized local edits.

## Reference and style library

Store a reference asset/URL, its role and provenance separately from tags and preferences. The [vocabulary](style-vocabulary.yaml) provides initial facets; a record may have several values and scoped extensions. Every proposed automatic tag needs attribution and review state. Correcting tags should not alter the source or erase prior user feedback.

A useful entry records observed visible properties separately from interpretations such as “calm.” A source can be available for analysis while not permitted for inclusion in a final artifact. Do not populate a large corpus by scraping copyrighted collections as an implied implementation step. Add an explicitly selected, appropriately sourced starter collection first.

Start retrieval with facet filters and text. Optional embeddings or visual similarity can later help find related material, but they cannot replace tag meanings or establish copying/rights clearance. For a preference gallery, diversify results across relevant facets and show why an item appears. Avoid turning one liked minimalist sample into a permanent filter that suppresses ornate or figurative work.

User preference belongs to a project/context and may target only color, contour, subject, material or another property. Retain negative and uncertain signals. Let the user remove or correct inferred preferences. A recommendation is a design hypothesis, not a personality diagnosis.

## Image and 3D adapters

Distinguish output roles: external-like inspiration study, subject study, reusable material, candidate, expression variant or application image. Generated studies must be labeled as generated; they are not evidence of external design history. Reference inputs must state their role and permitted transformation.

Adapters should expose actual capabilities: generation/editing, supported inputs, alpha behavior, dimensional limits, reproducibility controls when available, and editable source formats. Store provider/model identity when available, actual prompt, input versions, output paths and postprocessing. Seeds or identical prompts do not guarantee identical results across providers or versions.

Use a semantic art brief independent of provider syntax, then a provider-specific translation. Keep the prompt, not only the abstract brief, so the result can be understood. Do not put secrets in manifests, boards or feedback exports. Preserve provider failures and report unsupported requirements; retry policy must not silently switch role, fidelity, model or provider.

A requested metal treatment should preserve its target shape when that is the task. Detect or explicitly review shape drift before claiming it is a material-only variant. Raster-to-vector tracing is a separate craft operation with cleanup and fidelity checks. An SVG wrapper or excessive auto-trace nodes do not satisfy editable identity delivery.

Follow the installed image-generation skill when using that capability, including its actual fallback authorization. A future adapter design does not override it or imply credentials exist. The present domain is usable for research, planning, native vector work and reference organization without that adapter.

## Build in useful slices

| Slice | Outcome | Required acceptance evidence |
| --- | --- | --- |
| Project contract + deterministic renderer | Existing assets become honest comparison sheets and exports | Fixtures with holes, duplicate SVG IDs, clipping, missing resources, complex detail and text; correct source versions and size labels; failures retain previous exports |
| Selected construction or native editor capability | A real craft operation produces an editable revision and its source-derived views | Actual host prerequisites, intended document/object, preserved operands or native history, resolved geometry and source/export lineage; a command name or placeholder result is insufficient |
| Interactive local workspace | User and agent can complete and resume one design round | Compare → annotate → interpret → act → compare results; mixed preferences, unsubmitted suggestions, corrected interpretations, late/partial results, save failure/unknown outcome and restored context; keyboard/touch/narrow-width and accessibility checks |
| Curated reference browser | User can browse real references by meaningful facets | Provenance, unknown rights, mixed tags, scoped preferences and corrected tag behavior |
| Optional generation adapters | Art-directed output enters the same asset lifecycle | Capability negotiation, unsupported cases, provider failure, generation provenance and source drift handling |
| Production and craft extensions | Needed materials, fabrication and delivery checks | Tests with actual target media/runtime; no false universal quality gate |

These slices describe dependencies and acceptance, not an automatic commitment to implement all of them. Select a making adapter only when the intended craft needs it; ordinary native source authoring remains valid. First prove the smallest end-to-end use: load a real selected project, render a comparison, attach feedback to its source version, and resume design from that feedback. The renderer slice alone does not establish collaboration. When implementing the interactive slice, show that the agent can consume the right feedback and return a result to the same decision context; execution may use local tools without a model adapter. Broaden only after the core relationship is reliable.
