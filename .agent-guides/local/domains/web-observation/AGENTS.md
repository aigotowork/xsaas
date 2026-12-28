---
schema: document
description: Project-local Web toolchain for semantic layout, state and rendered checkpoint evidence.
---

# Web observation and feedback

Use for a browser UI's development feedback, component-state review or dynamic journey evidence in this project. Apply the [shared Web development domain](../../../domains/webdevelopment/AGENTS.md) for design/implementation and the local [checkpoint method](../../scenarios/observable-feedback.md) for observation and retention. These methods compose; this entry does not replace frontend guidance or an application's current contract.

Before planning, generating or reading UI images for design review, apply [UI image review](../../../../docs/development/visual-review.md). It specializes the shared observation method for this project: accessibility and executable behavior checks precede design review; each image batch needs a declared design question and a written design judgment afterward. Do not interpret shared advice to inspect rendered pixels as a requirement to read every captured image or to diagnose A11Y through screenshots.

Start at the owning consumer's `AGENTS.md`, scenario and existing runner. Keep scenario fixtures and run evidence with that consumer. Use component/source/state observers only when they are available in this project and answer the declared question; their actual README owns setup and limits.

Maintain the [feature scenario and its value](../../scenarios/feature-scenarios.md) before choosing a driver. Browser automation is useful because it can connect user actions to observable results; component/state inspection helps explain those results. Neither a component operation nor a screenshot alone proves the user could complete the flow or that a save persisted. The scenario determines whether to use an isolated Story, a real navigation path or an independent effect check. Keep that reason beside the chosen capture plan so the next Agent can adapt it instead of copying a sequence without its purpose.

## Choose a scene and tool

| Situation | Use | Retain and inspect |
| --- | --- | --- |
| Review an isolated component, page state or bounded interaction | Existing Storybook Stories or the consumer's state-preview entry; controlled args/fixtures and actual interaction | Story/fixture/version, state inputs, runtime changes and test results; images only for the declared design questions |
| Exercise navigation, submission or recovery in the real browser | Existing Playwright/E2E runner | Actual actions/trace, page/context identity, DOM/ARIA, related state and independent service/file effects; no image read required for executable assertions |
| Explain which mounted component or state produced a visual result | Current Inspection producer/client/public workspace, scoped to the admitted Document/session | Component/source identity, bounded named state, observation gaps and time/revision association with the visible result |
| Check accessibility, focus, keyboard behavior or measurable overflow | UI tests with axe, semantic/geometry assertions and actual keyboard actions; see [test coverage](../../../../docs/development/testing.md#ui-可访问性与读图的边界) | Passing results for the affected state; failures return to implementation/tests, not screenshot review |
| Judge information hierarchy, visual coherence or UX design choices | [UI image review](../../../../docs/development/visual-review.md) after the target state's required checks pass | Design basis, each batch's question, minimal relevant images and written observations, principle differences, user impact and decisions |
| Discuss a retained finding | Existing browser/Workbench/Feedback route, or current consumer-owned file feedback | Original run/checkpoint and evidence links, observation/expectation/impact and explicit decision |

Use the owning application's actual test runner and fixtures. Do not select an absent external example suite, recreate a setup command catalog here, or use a historical port/profile as current authority.

## Bind the three layers to one checkpoint

For an async save scene, prepare a controlled pending response and an independently readable saved result. Before the first write, declare the expected target, allowed effect count, draft retention and visible pending/success behavior. Then record:

- Semantic layout: selected page/region, component/control roles, runtime component identity and design links. DOM, AX and React trees may describe different relationships.
- State: relevant fixture/props, draft, selected object, pending phase, request/revision and current source. Only collect fields supported by the actual producer.
- Render: useful DOM/ARIA/geometry and viewport/DPR/fonts/theme; add pixels only for the design questions admitted by the image-review method. Use actual interaction/state evidence when a single frame cannot establish a transition.
- Context: step/action, capture intervals, mutation receipt or independent effect, expected/observed checks and missing sources.

Use controlled completion or observable predicates. Playwright actionability and retrying assertions help drive the browser; they do not prove business completion or product intent. Avoid `force` when obstruction is the property under test. A pair of identical screenshots can be a stable picture of an incomplete operation.

If Inspection and Playwright capture separately, declare the association limits. Verify the component and screenshot belong to the same admitted Document and scene; do not paste a new live state into an old node. A missing bitmap must remain missing. Inspection reads and explicit operations are different capabilities; selecting a component does not itself authorize a mutation.

## Keep execution and historical presentation separate

Use the runner's original scene/step/attempt identifiers and current artifact format. A consumer may attach a three-layer sidecar when a public runner has no native slot, but must label it as consumer-owned. Show criteria, actual actions, each layer, checks and gaps when browsing a node. Merely importing an E2E result does not provide guided Next/pause/takeover behavior.

Claims about visual quality require the image-review method's before/after records; captured images alone are not review results. Retain failed states, including late responses and navigation/context changes. For result-unknown writes, read the original result under its contract instead of repeating the action. BrowserContext isolation resets browser storage, not service state; the fixture owner must prepare and clean up its own resources.

Stop after the changed scenes and substantive failure paths have adequate evidence. Pure domain changes may need only focused tests; desktop extension claims must use the [VSCode domain](../vscode/AGENTS.md), not a Webview-only run.

Current project rationale and validation: [UI image-review guidance task](../../../../.controller/engineering-governance/tasks/visual-review-guidance.md). Official usage: [Playwright traces](https://playwright.dev/docs/trace-viewer), [ARIA snapshots](https://playwright.dev/docs/aria-snapshots), [visual comparisons](https://playwright.dev/docs/test-snapshots). Select versions supported by the real consumer.
