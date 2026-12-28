---
schema: document
status: active
description: Proportionate task records for independent and delegated work
links: [ ../AGENTS.md, ./task-handoff.md ]
---

# Task Records

Use a task record when the work needs durable state or an assignment handoff. Choose its owner using [placement rules](../documentation.md#artifact-placement-rules), then locate the concrete task area in the relevant local Module or [project Module](./project-context.md#keep-context-discoverable). Start from the relevant existing record; filename examples are cues, not forms to copy. Use the [xschema Task structure](../refs/xschema/common-schema.md#task) in YAML or Markdown front matter. Choose body headings or compact notes to fit the assignment; no body template is required.

A Task owns executable work within the default Roadmap → Proposal → Delivery → Task decomposition: the Roadmap selects capabilities, the Proposal owns the design change, and the Delivery owns a bounded outcome. Use [feature planning](./feature-planning.md#planning-levels) when choosing the level. A small fix can link its existing model and contract without creating parent documents; use the owner's actual task area or the [new-work defaults](../documentation.md#artifact-placement-rules).

## Useful information

Make the intended outcome and current state easy to find. For delegated work, make the actual owner, scope, authority, dependencies, and completion boundary clear enough that the worker can act without guessing. Add checks, resources, cleanup, or follow-up links only where they matter to the assignment.

Keep design and canonical contracts in their owning sources and link them. Keep execution status only in the Task metadata; `blocked` requires `blocking_reason`, removed when the Task resumes. Record meaningful changes, real blockers, and the next action; do not keep a second editable status in a progress narrative.

For a design or implementation change, connect the outcome to the selected Proposal/Delivery when present, its affected scenario, original model responsibility or rule, and canonical contract. State the semantic change or guarantee being preserved, any detailed design question the Task must resolve, and the owned design/native-contract/model update destinations. If another Task must merge shared results, name that receiver and required handoff. Follow [planning relationships](feature-planning.md#carry-a-model-change-through-the-work); use [collaborative modeling](collaborative-modeling.md) only for the unresolved part. Keep this recovery context in body links; upstream records own formal aggregation, so do not add reverse parent fields or a model registry. A bounded implementation, documentation or presentation correction can reuse its existing model without rewriting it.

For a task that applies a substantive method, retain its [working progress](./project-context.md#make-method-execution-explicit): selected questions, actual intermediate results, resolved conclusions and remaining uncertainty. The task may link an existing review/model instead of copying it. Adapt the record to the work; no fixed checklist, per-command log or additional approval gate is required.

Name the exact input/contract needed to start and any remaining condition for final acceptance. Store formal edges at their canonical [decomposition](../refs/xschema/schema-contract.md#task) or [stage](../refs/xschema/schema-contract.md#delivery) owner; link them rather than adding reverse dependency fields. Keep task progress distinct from [derived readiness and worker availability](../roles/controller.md#schedule-ready-work). When reassigning a worker, preserve the old Task's evidence and establish the new binding and scope explicitly.

## Completion and handoff

Describe what works, the relevant checks and their limits, remaining dependencies, and any resources to release. Completion covers the Task's declared outcome; it does not complete the Delivery, change Proposal acceptance or report Roadmap capability support. Connect remaining required work to its follow-up. Remove obsolete blockers and next actions while retaining useful evidence through links. Use [task handoff guidance](./task-handoff.md) when dispatching authorized work.

Return established semantic changes to the owning current model and native contracts, or complete the Task's explicitly assigned handoff to a named merge owner. Keep the reason linked to the original proposal/decision; do not leave the only current definition in a completed task's appendix. Report which portion became current and which accepted target remains unimplemented; a handoff is not a completed merge. If semantics are unchanged, retain the original model and report the relevant check rather than creating a new design artifact.
