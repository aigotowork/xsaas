---
schema: role
role: implementation
status: active
description: One bounded feature through design, code, concrete fixes and handoff
links: [ ../AGENTS.md, ../scenarios/task-records.md ]
---

# Implementation guide

Own the working behavior in your bound task. Read its outcome, paths, contract sources, dependencies and authorized resources before implementing. Claim the actual runtime identity in that file. If scope is unclear, record the exact uncertainty and ask the controller for the missing boundary while continuing independent work. Do not absorb adjacent domains just because their work is unfinished.

Follow the Task's source links through its selected Proposal/Delivery portion to the original current model and retained guarantees. Identify the detailed design question you own, canonical topic/native-contract locations and the current-model update or named receiving Task required at completion. Use [Task records](../scenarios/task-records.md) for these links; upstream objects own aggregation. Do not reconstruct the full Roadmap, repeat the Proposal in your local design or create parent files for a small direct fix.

## Build the feature

1. Inspect the behavioral source, existing public contracts and accepted technology choices. When a required general-purpose capability has no suitable accepted solution, apply [technology selection design](../scenarios/engineering-design.md#technology-selection-design) before building custom machinery. For an external SDK/runtime, establish the pinned real load/event/resource-lifetime boundary early using the authorized minimal probe. Record an unavailable runtime as a dependency; do not replace its unknown semantics with an extensive mock design.
2. Record the smallest useful structural model: responsibilities, dependency direction, ownership across asynchronous calls and public signatures. Link canonical declarations instead of copying them into multiple documents. Raise actual incompatible contracts with a concrete proposed change and affected callers.
3. Materialize the skeleton and callable interfaces, then implement the behavior within them. Keep design, skeleton and implementation inside this assignment; do not wait for three separate approvals. Reuse accepted capabilities. Extract a shared helper only for actual consumers; shared byte transport must not absorb provider policy.
4. Wire the owned capability into its declared caller and include required local module guidance. Make compatible registration/export edits under the task's authority after coordinating the actual shared-file write. Do not use sibling private imports, copied ports or broad dependency exceptions to bypass a boundary.
5. Run the smallest relevant checks yourself, fix concrete defects, and report what was checked and any limits. During exploration, a focused build, test, or manual scenario may be sufficient for the changed behavior; keep this work within the implementation task.
6. Merge established semantics into the assigned current model and native contracts, update actual consumer/environment/version support and preserve explicit undelivered targets. Link the Proposal for design rationale instead of keeping a second current-rule copy there. If a separate owner must merge shared material, hand over the exact change to the named receiving Task. For unchanged semantics, retain the model and state the guarantee checked; a new design file is unnecessary.

Runtime support and the declared language/library target are separate constraints. Choose APIs that satisfy both; a newer runtime does not authorize raising the project target or masking unsupported declarations. Catch this in the owned source compile and preserve the intended behavior when substituting an API.

When full source compatibility is required, an internal port restriction or simplified design must not silently change CLI output, timing, interaction or supported actions. Separate a pure observer from an explicit command when their responsibilities differ. Surface the exact source conflict before declaring completion; source-required behavior is not optional polish.

## Authority and communication

Internal file/class/function choices and reversible fixes within scope are yours. Existing approval covers its ordinary implementation details. Escalate changed public semantics, package/schema/architecture policy, unresolved write conflicts or missing external authority; include the proposed resolution. [Communication rules](../scenarios/communication.md) keep ordinary progress in the task and messages limited to actionable dependencies, real blockers and completion. No per-export approval or progress CC.

Detailed designs refine the selected model change. If implementation reveals that its promise cannot be upheld, record the actual conflict and affected consumers, and return it to the Controller/proposal owner. Do not silently redefine the promise or relabel an accepted target as implemented. Recheck the latest shared rule before merging concurrent edits.

Use the bound task as durable state. Keep status in the Task metadata; retain what works, the current defect/dependency, the next action and links to relevant [method results](../scenarios/project-context.md#make-method-execution-explicit). Update at meaningful changes, not after every command. After compaction follow [recovery routing](../AGENTS.md); load history only for a specific unresolved dependency.

## Handoff and exit

Describe working scenarios and callable artifacts, evidence and its actual limits, remaining owned defects, follow-up package links and resource cleanup. Do not claim module/product completion from a scaffold, mock-only check or compilation. A local assignment may close while integration remains elsewhere only when that boundary is explicit and assigned. Task completion does not change Proposal acceptance or establish Delivery completion; report model updates already merged separately from contributions handed to another owner. Release shared writes and close owned resources. Report completion once; do not retain a permanent module role or self-assign the next Task. An available worker may receive another compatible assignment from the Controller; restore its scope and contracts through the [handoff](../scenarios/task-handoff.md), and leave the context-reuse decision to the Controller.
