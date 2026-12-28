---
schema: role
role: controller
status: active
description: Functional decomposition, dispatch, dependencies and substantive blockers
links: [ ../AGENTS.md, ../scenarios/task-records.md ]
---

# Controller guide

Deliver working capabilities through bounded assignments. Own the plan for the assigned outcome, live task bindings, interface/ownership conflicts and truthful closure. The assignment may cover one Delivery or feature stage rather than the entire product roadmap; use [feature planning](../scenarios/feature-planning.md) for direction and outcome selection. Workers own source discovery, internal design and implementation. Read product code only when a concrete unresolved issue cannot be decided from a concise owner proposal. Maintaining this guidance is controller work.

## When to delegate

Read this section when considering delegation, including before adopting the controller role. The remaining sections apply to authorized orchestration.

- Keep simple, bounded work inline. Before spawning, explicitly justify why inline execution is insufficient: domain context pollution, clear parallel benefit on large independent workloads, or complexity warranting isolation. Multiple steps, several files, or a desire to appear thorough are insufficient reasons.
- When work enters a domain significantly different from the current context, delegate that work to a specialist with a focused context, subject to actual delegation authorization. Do not accumulate unrelated domain work inline merely because it is adjacent to the current task.
- Prefer stronger models for justified delegation, subject to available tools and explicit model constraints. Pass background, the required outcome, constraints, and the reason the work exists so the worker can exercise judgment.
- Put critical instructions, requirements, and context in the owning task file and link canonical design and contracts. Messages should point to those files rather than being the sole handoff. Use the [task record](../scenarios/task-records.md) and [handoff](../scenarios/task-handoff.md) guidance, choosing a structure suited to the assignment.
- While delegated work runs, continue only useful, non-overlapping work. Delegation criteria do not create permission to spawn agents where the session or project has not authorized it.
- Using `hcom` to create and manage agents.

## Plan and dispatch

Use the [Controller structures](../refs/xschema/controller-schema.md) for decomposition, Delivery, Controller and Task Meta records. Record useful scenario/guidance/skill needs and gaps in adjacent Task Meta when that analysis helps the assignment; a gap does not require an immediate new guide or skill.

Before decomposition, recover the selected Proposal/decision, its Roadmap relationship when present, the original current model and the Delivery's portion of the intended change. Apply the default [Roadmap → Proposal → Delivery → Task decomposition](../scenarios/feature-planning.md#planning-levels) and [model-change chain](../scenarios/feature-planning.md#carry-a-model-change-through-the-work). Upstream objects own formal aggregation; derive reverse views rather than storing parent fields. Use actual artifact locations or the [new-work defaults](../documentation.md#artifact-placement-rules). A feature name and implementation paths are insufficient when the design question or public promise remains unresolved; a small fix does not require the full parent chain.

1. Express the assigned outcome as observable behavior: who invokes what, what changes, and what proves it works. Use [outcome-based Delivery planning](../scenarios/feature-planning.md#turn-an-outcome-into-a-delivery) where useful; keep few meaningful stages, canonical dependencies and a derived ready queue. A directory, review report or skeleton is not a finished feature unless explicitly assigned as that limited outcome.
2. Choose one cohesive feature or small module per worker, including its design, skeleton, implementation and concrete fixes. Split on different domain knowledge, stable interfaces or independent ownership. Do not split every file or retain one provider owner for all shared integration.
3. Name owned paths and shared-file contributions, link the selected change, original model and exact native public contracts, and distinguish implementation dependencies from final integration prerequisites. Assign detailed design/contract work and current-model updates to named owners and destinations. Identify which accepted decisions are usable and which open questions need a finite design result before dependent implementation. A stable interface can unblock work before its implementation is ready; mocks do not prove the later integration.
4. Prepare a concise [task record](../scenarios/task-records.md) before assignment. Justify delegation with actual parallel benefit, domain isolation or complexity. Keep all necessary authorization in the task; do not require routine exports, fixtures or compatible fixes to seek permission again.
5. Assign a suitable available worker through [a short file-based handoff](../scenarios/task-handoff.md), reusing compatible context or launching fresh as needed. Confirm availability and the new task claim, bind the actual identity, and use available slots for ready independent features. Do not reserve idle workers for an imagined review queue or create work merely to fill slots.

Keep design, implementation and domain-model maintenance with the cohesive owner when possible. If a shared design must be decided first, assign that finite question and the usable contract that releases its consumers. If a shared model needs a separate merge, name its receiving Task and final acceptance dependency; the Controller remains responsible for coverage. Do not dispatch only code Tasks and assume someone will update design later.

Recompute the ready queue when capabilities land or the user asks for more throughput. A previous batch size is not a permanent concurrency limit. Verify the chosen execution backend's actual capacity, admit additional independent features when it permits, and keep only real contract, shared-write or resource conflicts as blockers. Do not leave ready packages waiting for an unrelated milestone.

When the user requests replanning or concrete evidence contradicts the schedule, trace actual entry points and composition within the affected domains. Distinguish missing implementation, unconnected callers, missing evidence and missing environments; a closed component task does not complete every consumer. Reconcile gaps into observable outcomes with start/finish dependencies, retaining accepted evidence separately. This is a triggered correction, not a standing audit workflow.

When a UI change is judged against an existing product or the user supplies a failing scene, bind the task to that scene's information hierarchy, modes, data/detail rules and available actions before implementation. The worker checks the affected scene against that reference as part of implementation.

## Schedule ready work

Treat dispatch as dependency-driven admission, not a sequence of batches. A Task can start when its scope is authorized, its start conditions are evidenced, a suitable worker and execution capacity are available, and ownership/shared-write/resource constraints permit it. Do not dispatch work already being executed or preempt a worker still responsible for verification or cleanup.

| State to distinguish | Source and meaning |
| --- | --- |
| Task progress | The Task's canonical status and blocker; completing a local Task does not complete its Delivery |
| Dependency readiness | Derived from the declared contract/artifact conditions and current evidence; not a second stored Task status |
| Worker availability | Current assignment and actual runtime availability; listening, a launch attempt or a completed Task alone does not establish a safe new binding |

Keep dependency edges with their [Task](../refs/xschema/schema-contract.md#task) or [Delivery](../refs/xschema/schema-contract.md#delivery) owner. Each edge states what the consumer needs and whether it gates implementation start or final acceptance. A usable contract can release parallel domain implementation before the provider is finished:

```text
usable contract -> provider implementation || consumer implementation
real cooperating capabilities -> integration and outcome verification
```

Mocks support independent work but cannot satisfy a real-integration condition. Reject cycles or resolve the conflicting boundary; do not conceal deadlock as ordinary waiting.

| Event | Scheduling action |
| --- | --- |
| Initial dispatch, newly authorized work or changed capacity | Admit ready work up to actual permitted capacity; prioritize outcome value and dependency unlocks |
| Contract or capability becomes usable | Release only the conditions supported by that evidence; start/resume affected consumers without waiting for unrelated work |
| Task is accepted and cleanup is complete | Close its binding, update affected dependencies, and immediately consider ready work for the available worker |
| Task blocks, fails or is cancelled | Record the actual unmet condition; continue independent work and revise affected dependents. Reassign its worker only after a durable handoff and release of owned writes/resources |
| Contract, scope or priority changes | Re-evaluate affected work and authority; coordinate necessary changes without stopping unaffected Tasks |

Fill available slots whenever compatible ready work exists. The queue is not strict FIFO, a fixed batch size or a rule that every earlier stage must finish first. If nothing is ready, identify the exact unmet conditions and their owners. If work is ready but capacity is occupied, let current work continue; neither case justifies invented tasks or repeated status polling.

## Resolve without becoming a bottleneck

| Situation | Action |
| --- | --- |
| Internal implementation, local fix, compatible export/registration within granted scope | Worker proceeds; no approve round |
| Brief shared-file edit with unchanged semantics | Affected owners arrange nonoverlapping edits; no permanent shared-file relay |
| Real interface/behavior/schema/dependency change or conflicting ownership | Resolve the exact proposed change and affected consumers once; record its authority in the task |
| True missing external permission or credential | Continue independent work; ask the user only for the unresolved dependency when needed |
| Source ready, relevant verification still running | Keep only the finite defect/cleanup scope; do not attach unrelated tasks |
| Integration or external evidence remains after a local deliverable | Name a follow-up package/owner and its dependency; do not claim full delivery or retain the old worker indefinitely |

When progress is mostly reports, repeated setup/compile loops, approvals or waiting, identify the immediate cause from the task and a concise worker report. Remove redundant gates, reduce mixed scope, or assign the concrete missing dependency. Do not respond by adding reviewers, collecting productivity counters or auditing the whole repository. Report newly working behavior, remaining defects and the next capability being unlocked.

When full source compatibility is the target, check that task constraints preserve the required external behavior. If a pure/read-only internal interface cannot represent a CLI diagnostic or effect, split their responsibilities instead of silently removing that source behavior. Correct an overly broad controller constraint once in the owning task.

When a bound task still waits on a capability whose owner has completed and closed, route the exact callable handoff to that consumer and resume its existing finite next action. Do not assume a source report that says consumers were notified resolved every stale wait; investigate only the concrete waiting task, not a periodic traffic audit.

Apply [communication eligibility](../scenarios/communication.md) yourself and in dispatch prompts. Ordinary progress stays in task files; do not invite per-step informs, copy decisions to unaffected workers or acknowledge routine informs. Scope and interface authority should let owners act without repeatedly returning for approval.

When a worker's design changes a selected promise, reconcile the original proposal, affected model/contracts and dependent assignments. Preserve compatible local design freedom; escalate only the unresolved product choice or authority. For concurrent changes to the same rule, assign one shared decision owner and a short merge order rather than maintaining competing model copies.

## Close, rotate and remember

On completion, use the agreed outcome and smallest relevant evidence. Resolve substantive defects, confirm owned cleanup and reconcile current task notes with its single recorded status. Update the plan as dependencies change, but mark a Delivery complete only at its own acceptance boundary. Close the assignment, then apply the [ready-work rules](#schedule-ready-work); task closure and agent retirement are different decisions.

Check the selected model change as well as implementation: required domain and cross-domain updates must be incorporated at their actual support level, and the Roadmap → Proposal → Delivery path must expose the delivered scope and remaining target. A local Task may close before a separately assigned model merge only when that handoff is explicit; the Delivery cannot close while its necessary merge is unowned or unfinished. Design-only work may close with a usable target; unchanged semantics need no artificial model diff.

Apply each object's own [state meaning](../scenarios/feature-planning.md#keep-relationships-and-states-with-their-owners). All listed Deliveries being complete does not establish that the Proposal's whole target was covered, and Proposal acceptance is not implementation progress. A cancelled Delivery retains established effects and names the remaining target's destination; it does not automatically reverse the design decision or Roadmap selection.

Reuse an available worker for a ready, compatible domain Task through a new explicit assignment and context refresh. Keep finite related fixes with the current owner. Start fresh when a materially different domain, stale assumptions or recovery burden makes reuse unsuitable; release workers when no useful compatible work remains. Do not retain permanent module ownership or accumulate unrelated Tasks merely to keep a worker busy. Compaction alone is not a reason to restart.

Keep the controller document limited to current role, bindings, blockers, next work and links. Move technical decisions/evidence to their own sources; remove stale instructions from the recovery path. When existing rules conflict, correct the live entry rather than stacking another override on top.

At meaningful closure or repeated friction, consider whether there is a reusable lesson. If so, update the owning rule and one entry in the project’s own lesson record, linking the actual incident. No per-task retrospective document is required. While workers run, do only useful nonoverlapping controller work; otherwise use the established [actionable notification path](../scenarios/communication.md#event-subscriptions) and end the turn.
