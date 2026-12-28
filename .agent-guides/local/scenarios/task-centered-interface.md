---
schema: scenario
description: Design task-centered interfaces and prevent explanatory copy from substituting for usable product behavior
tags: [interface-design, task-centered-design, interaction, content-design]
---

# Task-centered interfaces

Apply before designing, implementing or reviewing a product interface, including prototypes and small changes. This project specialization refines the shared [interface requirements](../../scenarios/interface-design.md): it owns task/copy decisions, while that guide owns the shared layout, density, accessibility and styling requirements. Reuse the affected feature's existing scenario; a bounded change needs no new planning document.

**Design the user's task, then its visible information and controls. Do not turn the application into a description of its modules.**

## Start from the task

Before choosing cards, headings or descriptions, identify:

1. What the user needs to accomplish and which object or content they are working with.
2. Which actual values, states, relationships or evidence they need to see to act or decide.
3. Which control performs the action, what changes afterward, and how the user recognizes success or recovers from failure.

Use the answers to select layout and local disclosure. A read-only task may end in understanding, comparing or copying useful information; it does not need a mutation button. If a region contributes neither useful information nor a necessary action, remove it. Do not fill it with a module introduction or invent data to make it look complete.

## Reject explanation in place of interaction

Reject these patterns even when the text is short or sounds helpful:

| Pattern | Required correction |
| --- | --- |
| A module card says “Manage your X here” but shows no X or state | Show the actual objects/values and relevant actions, or use one clear navigation item |
| A page explains its own title, tabs, buttons or grouping | Let names, position, selection and feedback express the relationship; remove the repetition |
| A user-facing region narrates author/engineering context unrelated to the current user's task | Keep that context in its owning docs; retain technical product facts, compatibility and limitations where they inform the user's decision |
| A generic motivational card supplies “Next step” without a real pending need | Remove it; show next actions only when actual task state justifies them |
| A control labelled “Manage”, “Edit”, “Connect” or “Create” opens an introduction to that capability | Route to the corresponding objects or bounded operation; include instructions needed to complete it, and offer optional help for depth |
| A prototype substitutes feature explanations for the interaction under discussion | Simulate the relevant object/state/action loop with clearly identified sample data, or omit the unsupported action; do not invent production capability |

Moving redundant text into a tooltip, accordion, popover or dialog does not make it useful. Progressive disclosure is for relevant secondary controls or details, not a storage place for discarded copy. A framework's `CardDescription` slot is optional; a component template does not justify filling it.

## Write at the point of need

Keep text when it helps the current user identify something, make a decision, act, interpret a result or recover. Prefer a clear label and visible state to a paragraph teaching a familiar control.

- Use direct names and verbs: “Account settings”, “Edit name”, “Save”. Do not use slogans as navigation or settings headings.
- Keep field labels, units, meaningful constraints, consequences, status, errors and recovery instructions. Do not replace an ambiguous label with an unexplained icon just to reduce words.
- For unfamiliar domain rules or integrations, place the necessary explanation beside the affected decision; use optional help/examples for depth. Do not move prerequisites or destructive consequences out of reach.
- Loading, unavailable, permission-denied, partial and empty states are different. Provide the actual state and a legitimate next action when one exists. An informative empty state may need a sentence; it must not claim unsupported functionality.
- Keep prototype/sample status at the preview boundary. Do not repeat its engineering limits in every product region. Never present sample state or success as a real service effect.

Marketing, onboarding, documentation, articles and analytical/read-only content can legitimately need substantial text. Select it by the reader's question and decision: a homepage needs an honest value proposition; an unfamiliar workflow may need instruction. This rule rejects irrelevant or duplicated explanation, not prose itself. It does not authorize deleting user-authored content, accessibility text or necessary safety information.

For this project, preserve the local working context without forcing every task into a fixed-height viewport. Allow document flow when fitting one viewport would hide prerequisites or create competing scroll regions, especially at narrow widths or enlarged text sizes. Keep necessary instructions, errors and their controls easy to relate and reach.

## Review behavior and content together

Use representative content and one actual task path. Keep the brief answers in the existing review/task record when needed; do not add a permanent registry of strings.

- For each disputed region or sentence, name the specific information, decision, action or recovery it supports. “Helps users understand the module” is insufficient without the concrete user question it answers.
- Remove that copy provisionally. If the task becomes unclear, first inspect object names, hierarchy, affordances, current state and feedback. Restore text only when a real knowledge gap remains, at its point of need.
- Operate the primary and disclosed actions. Check that entry → object → action/interpretation → result → return matches the label. A button that merely opens explanatory text does not prove a management task works.
- Check the changed states and narrow layout. Require both useful content and usable behavior; passing axe, fewer words or a finished screenshot cannot establish this design judgment.

For changed behavior, reuse the owning Storybook or journey assertions to check the task's expected result, not merely that a dialog, toast or changed URL appeared. A mock call proves dispatch, not persistent service success. Report an observed task failure separately from a content-review candidate or an uninspected state. Quote the disputed region and its concrete task cost; do not turn word counts, `div` counts, keywords, control ratios or a minimum interaction complexity into design gates. Follow the [check mechanism and evidence limits](../../../docs/development/product-experience.md#检查机制任务结果与内容相关性) when extending these checks.

## Examples and boundaries

| Situation | Reject | Prefer |
| --- | --- | --- |
| Name setting | “Make your account more you. Manage your personal details here.” | Current name + “Edit”; labelled field and Save/Cancel when editing |
| API keys | Description card → “Manage” → another explanation | Named keys, actual status/expiry and applicable create/revoke controls |
| Team with no members yet | “A clear starting point for seamless collaboration.” | Honest empty state + invite/create only when permitted; distinguish a permission restriction from an empty list |
| Irreversible deletion | Removing all explanation because it is text | Identify the target and irreversible effect in the confirmation; clear Cancel/Delete actions |
| OAuth permission choice | Generic “Connect your tools” prose | Requested access, affected account and consequences, with authorize/deny controls |
| Reference article or read-only report | Replacing substantive content with buttons | The evidence/explanation needed for the reading or comparison task; clear structure and exact values |

Method rationale, professional references and observed evaluation belong to the [product experience design](../../../docs/development/product-experience.md#指引为何需要改写), not the product interface.
