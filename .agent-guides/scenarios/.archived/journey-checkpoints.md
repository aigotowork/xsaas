---
schema: scenario
description: Associate three-layer UI evidence with Journey steps and actions, then inspect saved checkpoints without replay.
tags: [journey, checkpoints, observation, evidence]
---

# Retain and read Journey checkpoints

Use when a UI scenario needs step/action evidence, a saved journey needs explanation, or feedback must refer to a specific observed transition. Read [observable feedback](observable-feedback.md) for the shared three-layer model and effect/restoration rules. Select the relevant Web, VSCode or TUI guide for actual capture. A pure function change with adequate tests does not require a journey or these files.

## Choose the actual execution owner

First maintain the [feature's scenario and value](feature-scenarios.md), independently of this tool choice. A journey explains the intended sequence; a run records what happened; its checkpoints preserve the situations needed to interpret that occurrence. This separation lets a future reader understand a failure without silently executing old actions or judging old behavior against a rewritten expectation. Use the scenario's claim to decide what to collect, and keep every meaningful step's verification or evidence gap visible.

Read the consumer's scenario and the installed runner's README, public declarations and release identity before invoking a command. Select an existing execution binding, native recording/Context API, or an offline checkpoint reader according to the required boundary. These are alternatives, not successive required conversions.

| Mechanism | Use and limitation |
| --- | --- |
| Authored runner | Binds original steps to actions and owns live resources; use its actual supported plan format |
| Native recording and fixed Context | Retains occurrences, attachments and selected source basis through its public API; hosts still own admission and lifetime |
| Source mapping | Relates product nodes/criteria to declared execution or reading consumers; mapping alone executes nothing and proves no coverage |
| Offline checkpoint reader | Reads explicit saved artifacts and produces a portable report; it acquires no target and replays no action |
| Aggregate bundle reader | Groups explicitly selected runs for reading; it does not schedule dependencies or restore live state |

Use the release's declared documentation/command entries for exact invocation and dependencies. The older standalone Journey tool, a native Journey SDK and a sidecar reader can have different formats: keep their identities and receipts separate. If a selected executor is absent, retain a design and evidence plan, or use an authorized manual/available runner; do not invoke an author's fixed demo or claim unsupported integration.

## Map a checkpoint to the process

Preserve the runner's existing identifiers and original basis. A checkpoint is an observation attached to an occurrence, not a replacement for the scenario or execution plan. The selected runner's public declarations own exact record fields. A consumer sidecar remains a separate format; it does not change those declarations.

| Process object | What the checkpoint should reference |
| --- | --- |
| Scenario / criterion | Original goal, preconditions and expected result; retain the version used by this run |
| Plan / preparation | Actual driver, implementation/build, fixture inputs, environment and resource owner |
| Run / attempt | One new execution identity; retries keep prior attempts and their evidence |
| Step occurrence | Stable step key plus this occurrence's identity and actual prefix; several checkpoints may belong to one step |
| Action occurrence | Actual action identity, input route, result or unknown effect; several actions may precede one checkpoint |
| Checkpoint | Unique observation ID, semantic/state/render coverage, capture boundaries and explicit correlation to the original run/step/action |

Use the selected reader's shipped schema. Preserve plan/attempt/action identities, capture intervals, revisions, coverage, host/build/fixture and environment through its supported fields. Those observations do not grant current authority.

## Prepare, execute and retain

1. Select one real user goal and a failure that would invalidate it. Map the selected steps/criteria to the actual executor. Keep absent bindings and unexecuted prefixes visible.
2. Choose meaningful observation boundaries: prepared state, important transition, pending/error state and outcome as required by the risk. Declare all three layers and their producers before execution. Reuse immutable artifact references when unchanged.
3. Acquire only task-authorized fixture resources. Keep action execution with the original runner/host. Record target, input route, outcome and independent effects; a component operation skips some UI interaction and cannot prove keyboard/pointer behavior.
4. Wait for the consumer's actual completion or revision boundary, then capture the selected semantic layout, state and render artifacts. Keep action result, parser/render completion and image time distinct. An independent sample with no reliable association needs a partial/stale/unknown explanation.
5. Store artifacts under a new run directory. Prefer relative paths, clear origin text, capture time and optional SHA-256. Keep input basis and raw data; derivatives declare their rendering route. A screenshot failure does not erase a successful action and never authorizes replaying it.
6. Retain the observation through the selected native recorder, or create the sidecar manifest when choosing an offline reader. Use the original identities and action/check vocabulary. Keep capture availability separate from later association freshness: noncaptured layers require a reason; a stale association keeps the captured content and explains which current link or revision no longer holds. A later source change does not erase the historical capture. A saved artifact whose declared hash no longer matches is unavailable evidence, not a new version of the old capture.
7. Validate and read through the selected consumer's supported entry. Use its shipped CLI/API and a new output directory outside the source run. Read the selected checkpoint, expand provenance, inspect actual rendered artifacts, and compare checks with expectations. Native Journey consumers do not need an additional sidecar manifest.
8. Link feedback to the run, checkpoint and relevant action/artifact. Keep observations, interpretation and requested change separate. Use the consumer's existing Feedback mode; a machine check does not perform human acceptance. Fixes produce a new linked run, leaving original evidence unchanged.

Keep the final manifest and report with the consuming project's evidence. Do not place business scenarios or runs inside the Journey tool. Fixtures belong to the consumer; saved plans do not grant execution authority to future readers.

## Failure and history decisions

| Observation | Required next action |
| --- | --- |
| Invalid manifest or duplicate checkpoint identity | Repair the consumer manifest; validate before treating its nodes as readable evidence. Keep existing outputs intact. |
| Missing file, path outside the run, symlink, digest mismatch or unreadable format | Preserve the visible gap. Correct an accidental manifest reference only from original evidence; never silently fetch a URL or recapture current state as history. |
| Partial or stale layer | Read the other layers and explain the narrower claim. Preserve original checks; do not turn a capture gap into business failure or success. |
| Action succeeded but capture failed | Retain the action result. If a new observation is useful, capture it under a new time/identity without repeating the action. Stop dependent execution when the necessary premise is unknown. |
| Action dispatched but result unknown | Preserve original action identity and stop automatic advancement. Use only the original domain's recovery policy; no generic retry from this viewer. |
| Need to inspect an old node | Select its saved checkpoint. Selection only changes the displayed section; no runner, connection or target is restored. |
| Need to rerender saved inputs | Use explicit compatible code/dependencies/fonts, a safe rendering entry and new artifact identity linked to the old node. An image reconstruction is not the original output. |
| Need to reproduce or continue | Reexecution creates a new owned run and checks current prerequisites. Continuation requires a still-live original controller and its current admission/revalidation policy. A JSON manifest does not provide either. |

## Package several scenario chains

When one observation task selects several scenarios or attempts, keep the declared inventory and category membership with that consumer. Use the selected bundle reader with explicit saved checkpoint manifests. Native records use their consumer's supported reading or grouping entry; the existence of a Bundle type does not establish a callable aggregation service. Maintain each member's goal, coverage basis and missing/unexecuted reason; preserve every selected run's original identity, attempt/variant and current/historical/comparison role. One member may appear in several categories without becoming several coverage units.

Generate a new bundle directory, then open its category → member → run → checkpoint links. The package carries the explicitly selected evidence bytes; task, basis and finding references remain inert text unless the original manifest explicitly includes their artifacts. Inspect a failed or missing member as well as the normal path, and distinguish original checks, coverage, evidence gaps, resource cleanup and packaging success. A historical failure remains visible after a new attempt.

Categories order reading, not execution. Declare real dependencies with the required artifact/identity, admission condition, unknown-result policy and resource owner; the reader does not schedule them or transfer live state. Existing Journey runs may contain multiple scenarios; a sidecar may accept only a single-scenario format without redefining native Run identity. A single saved chain needs only the original reader, not an additional bundle.

## Finish the selected claim

Retain the scenario/plan basis, artifact origins, actual actions/checks, gaps and cleanup. Open the selected consumer reader, or the generated HTML when using an offline reader, and inspect the relevant checkpoints; verify source hashes and effects do not change. For visual claims inspect the actual image, not only a JSON success flag. A static reader can display every stored layer while a layer remains incomplete or stale.

Close owned processes, subscriptions and temporary hosts when the receiving work no longer needs them. For a borrowed host, arrange closure with its owner and preserve the admitted lifetime through handoff. Report the actual command, record or manifest, reading entry, checks and evidence limits. Stop when the requested scene is understandable and the selected claims are supported; do not expand into a product protocol, full host matrix or universal restoration system.

In harness-kit, component `journey` owns the standalone CLI format, `journey-core` owns the native SDK, and `observable-evidence` owns the selected checkpoint/bundle and terminal/Code adapter resources. Find their public usage through each manifest documentation resource under `docs/tools/<component-id>`; do not infer SDK commands from a component name. The [observable-evidence Skill](../skills/observable-evidence/SKILL.md) provides a compact method entry.
