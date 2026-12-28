---
schema: scenario
description: Select and reuse tools for disposable VSCode host inspection without overstating automation or screen access.
tags: [vscode, tools, automation]
---

# Tools and reusable automation

Use this guide when choosing how to exercise a native surface, capturing visual evidence or replacing repeated exploratory commands with a maintained scenario. The feature owns its [goal, steps and expectations](../../scenarios/feature-scenarios.md); reusable mechanisms should remove repeated capture and packaging work while preserving that meaning. Read the active runner's source/usage before execution. A historical PID, port, window ID, profile or bridge file is not current resource authority.

## Select the interaction surface

| Needed observation/action | First adequate tool | Boundary |
| --- | --- | --- |
| Inspect contracts, contributions and source | `rg`, actual manifest/entry and installed VSCode type declarations | Static facts do not establish rendered availability |
| Create a dirty document/selection, observe active URI, invoke a bounded API or inspect registered commands | A disposable extension-host test/bridge using real VSCode APIs | API invocation does not establish discoverability or physical input |
| Inspect a Webview frontend and its Host message result | Select its actual owned frame/target and pair DOM/image observations with the extension-host request/result and independent effect | A standalone browser fixture or top-level Workbench DOM does not prove actual Code messaging, resource policy or rendering |
| Inspect/click a TreeView, QuickPick, Comments input, workbench action or capture its renderer | Owned Electron renderer through CDP when available | Top-level DOM/capture may omit native OS menus and Webview content |
| Inspect an OS context menu or actual composed window | OS capture restricted to the owned window ID | Capture availability, permission and native input are separate facts |
| Drive an OS menu that renderer input cannot reach | An already available, authorized native automation mechanism with verified target/focus | Do not promote an unvalidated key probe to a standard driver |
| Assert persistence, second-consumer integration or process exit | Actual filesystem/provider/CLI/process observations | Neither screenshots nor UI callbacks prove these effects alone |

Start with the existing adequate mechanism. Do not install an automation package, replace the extension architecture or build a general desktop framework to resolve one screenshot. Consider a shared tool only after an actual second consumer or repeated primitive justifies it.

If a concrete gap remains, consult [optional tool skills](scenarios.md#optional-tool-skills) for the researched Playwright and screenshot methods, prerequisites and adaptations. A downloaded SKILL or a research checkout does not establish tool availability.

## Collect and map checkpoint artifacts

Use [the acceptance checkpoint plan](acceptance.md#plan-the-three-layers-at-checkpoints) to select observations before acting. Keep the runner's retained facts and images as the source; attach their references to the owning scenario report. Reuse captured artifacts across unchanged checkpoints only when their scope/version still explains the claimed state. Never replace an unobserved runtime fact with a design value without labeling its origin.

| Needed checkpoint material | Current concrete source or tool choice | Retention and limit |
| --- | --- | --- |
| Semantic surface/layout | Extension manifest/public contributions as expected structure; actual renderer controls/labels, thread/resource relationships from Host facts; selected Webview frame or OS-menu capture | Retain the observed relationship and source reference. Do not infer visible/enabled state from contributions or claim unmounted virtualized rows are absent. |
| Document and application state | Current Editor bridge `source`, `document` and `facts` observations; focused public APIs when extending an authorized scenario | `document` returns version/dirty/text for an explicit document. `facts` has active URI, documents, threads and pending commands, but is not a full state dump and does not include every document version. Preserve the requested URI and collection interval with readback. |
| Input focus and selection | Actual editor API selection fixture plus current renderer focus/active-group observation; an explicit probe if the claim requires more | `activeTextEditor` alone cannot prove which native control receives typing. Label setup via API and input via renderer separately. Missing selection/focus facts remain missing. |
| Rendered evidence | Driver screenshot plus DOM text; selected-frame observation for Webview; current PID-bound window helper for an OS surface | Screenshot and text are separate reads. Keep capture route, target, scale, interval and missing surfaces; no atomic cross-layer snapshot is implied. |
| Actions and effects | Scene calls/assertions, Host command observations, buffer/disk/provider readback and process exits | Keep exact controls and injected argument seams. Wait for the contract's effect, not a fixed delay; command settlement and successful image capture are not persistence evidence. |
| Run identity and cleanup | Current `run.json`, scene result files, `acceptance.json` and `lifetime.json` from the application runner | Preserve source/output identity and original limits. Retained paths are historical references, never authority to reconnect or replay. |

Read [the current runner usage](../../../../apps/vscode/test/review-experience/README.md) and the selected scene source to choose a callable command and real prerequisites. Use the smoke scene for host/capture/lifetime only; use the current inline or draft scene for its documented document lifecycle; use native-menu capture for visibility only. Settings and dependent historical scenes have separate starting conditions. Do not compose scene names into a new presumed campaign without checking those conditions.

The current [Host bridge](../../../../apps/vscode/test/review-experience/host.cjs), [driver](../../../../apps/vscode/test/review-experience/driver.mjs) and [draft scene](../../../../apps/vscode/test/review-experience/draft-save-scenes.mjs) supply the application capture seams. They do not automatically collect every planned checkpoint field or emit the checkpoint format. When a required observation is absent, record the gap or extend the application-owned scenario under its own assignment; do not fabricate history or copy its driver into guidance.

## Export a retained run

Use the [saved Code export contract](../../../../harness/method-tools/evidence/README.md) for the saved export API. Use the application-owned native runner for preparation and new captures. The same exporter accepts different consumer scenarios and selected checkpoints. It reuses the canonical checkpoint validator/attachment reader, creates a new self-contained bundle, preserves original bytes and hashes, and exposes unavailable material. The original runner remains the only Code launch, action and lifecycle owner.

Supply a feature-owned scenario selection with steps, expectations, original action/check outcomes and layer descriptors, plus the exact saved `run.json` and a new output directory. Keep the feature's independent effect checks in its scene; the exporter preserves their reported results without executing or judging them. Read the bundle through the linked canonical reader and compare the retained facts with the scenario expectation. Export success proves packaging, not a successful save or human acceptance.

For new live steps, bind the existing bridge/driver at the scene boundary and retain target/version and collection timing. Business actions, readiness, Webview frame/message binding and effect assertions remain consumer work. The prepared saved-export mechanism does not require rebuilding capture infrastructure, and it cannot fill a missing runtime observation. Two real historical scenarios and a missing-image fixture demonstrate reuse in the recipe's evidence; they do not establish a new Code E2E run.

## Workbench CDP

The Editor experiment launched a disposable Code process with `--remote-debugging-port=<owned-port>`, then used Node's available WebSocket implementation to call CDP. Check the selected Node runtime for required APIs; this observation does not change application engine constraints.

Bind the automation to its run manifest: owned process and port, unique window title and returned target ID/URL. Check the actual debugger listener is local; do not attach to an arbitrary first page or a user's existing debugging port. Keep the debugger lifetime inside the disposable host.

Useful operations are `Runtime.evaluate` for bounded DOM observations, `Input.dispatchMouseEvent` / `Input.dispatchKeyEvent` / `Input.insertText` for renderer input, and `Page.captureScreenshot` for the target renderer. Record direct DOM activation or fixture API edits if used. Their success is not proof of OS-level keyboard handling.

Use semantic selectors scoped to the active surface and a specific label. Match a QuickPick's label, not any substring in the whole row: a “Markdown” description may itself contain “YAML”. Reject ambiguous matches. Check visibility, clipping/viewport and enabled state before clicking; nonzero width alone is insufficient. For a coordinate click, verify the intended element at the point and wait for stable layout when the surface moves.

These are selection requirements, not guarantees supplied by every driver. The inspected Editor `click` helper selects a text-containing, nonzero-width match; it does not implement all [Playwright actionability checks](https://playwright.dev/docs/actionability). Use the scene's real observations to establish readiness and record unmet checks. Playwright's [Electron API](https://playwright.dev/docs/api/class-electron) is an experimental alternative to assess for a concrete gap, not proof that the current Code runner uses it or that native OS dialogs are automated.

Account for virtualized lists: DOM absence can mean the row is outside the rendered viewport. Use the actual search or bounded scrolling to expose it before concluding it is missing. When coordinates come from a screenshot, identify its CSS/device-pixel scale and crop origin; an OS window image and renderer input need not share coordinates.

Scope a Comments input to its intended editor group and thread. If the reply input is collapsed, expand its real placeholder before typing. Multiple open discussions or a long-draft editor make a global “first comment editor” selector unsafe.

Wait for an expected state such as a visible picker title, new native thread, saved record or child exit, with a bounded timeout. Fixed delays may allow animation to settle but do not prove readiness. On failure, save the current target, visible text/image and action log before deciding whether the click missed, the control was disabled or the product rejected the operation. Do not click Save again without checking the original effect.

Treat a Webview as another rendering boundary. Inspect available owned frame/target information or use an owned-window screenshot. Top-level `document.body.innerText` may contain only the tab title; it cannot establish that the Webview rendered its content.

## macOS window capture and permissions

The current project has successfully used `CGWindowListCopyWindowInfo` to obtain windows filtered by an explicit Code PID, followed by `/usr/sbin/screencapture -x -l <owned-window-id> <evidence-file>`. Keep helpers/output under the owned temporary or application test root. Revalidate the process/window mapping at capture time; do not copy example IDs from old evidence or capture the full desktop.

Renderer and native-window screenshots answer different questions. In the observed Code build, editor/Explorer context menus appeared in the owned-window image while the renderer menu query was empty. Changing a disposable `window.menuStyle` preference did not establish that these menus became renderer DOM.

Window capture does not require sending OS input. If native input is necessary and authorized, establish the target process/window and current foreground immediately before the action. A command return value, `Page.bringToFront`, or an earlier focus check is not proof that the intended menu received a key. Check the resulting UI. Stop the probe if it modifies the source fixture or misses the target; restore only owned fixture data and retain the failure.

| Actual failure | Next bounded action |
| --- | --- |
| Renderer screenshot omits a native menu | Use an owned-window capture; keep the renderer result as a surface limitation |
| `screencapture` cannot create an image | Record exact stderr and current PID/window validity; distinguish a stale/inactive window from an observed permission denial before requesting access |
| AppleScript/System Events hangs | Bound and terminate only the owned probe; do not keep launching blocked copies or infer a permission cause without evidence |
| Swift helper fails SDK/module compilation | Record a toolchain failure; use an already adequate C/Objective-C/system alternative if bounded, without repairing the system SDK for this task |
| Key injection reports success but changes the wrong field | Stop native input, retain the outcome and use validated renderer actions or record the remaining gap |
| The OS explicitly denies required capture or native control | Continue independent checks. Report the denied API, required scene, available fallback and the precise permission needed by the actual controlling process |

Screen Recording and Accessibility/Automation concern different operations and controlling processes. Do not request all of them speculatively. Follow existing user/Task authority; a guide does not grant OS privacy changes. If a permission change is genuinely required, explain the actual denial and concrete action it would enable. Do not reset privacy databases, alter settings or treat elapsed time as permission.

## Reuse the current application harness

The concrete implementation and callable commands live in the [Editor acceptance README](../../../../apps/vscode/test/review-experience/README.md), with actual receipts and limits in the [Session/Comments Task](../../../../products/.controller/editor-review-experience/tasks/session-comments.md). Read that usage before execution. It owns the supported runtime, executable selection, scene names and their dependencies; do not copy another editable command catalog into guidance.

The accepted runner owns launch → selected scenes → evidence → cleanup, loads the original extension, and supplies an explicit per-run `REVIEW_RUN_FILE`. Reuse its driver and owned-window capture instead of reviving historical inline snippets or a global last-run pointer. The native capture helper identifies one window from the current owned PID/profile; it does not supply native keyboard injection.

As of the 2026-09-29 owner handoff, smoke and native-menu capture have separate actual receipts. Business acceptance was performed in staged runs. These do not establish one uninterrupted unattended pass of the full default chain. Native-menu screenshots establish visibility; inspect the scene's recorded input before claiming a menu item was invoked. Historical failures and the retired key probe remain in the [authoring evidence](.sketches/method-basis.md).

## Turn exploration into maintained scenarios

When a launch, wait, menu operation, capture or cleanup sequence repeats, improve the owning runner/helper rather than adding another near-identical inline script. Keep fixture-specific assertions in scenes and generic mechanics in the driver. Preserve exploratory failures as evidence; promote only the useful procedure.

When maintaining or extending the runner, preserve these boundaries:

| Layer | Required behavior |
| --- | --- |
| Run owner | Pass an explicit per-run manifest to every driver/scene; own process handles, profile/root, port, evidence output and final cleanup |
| Driver | Bounded connection/readiness waits, exact surface/label selection, action log and capture; no business policy or implicit mutation retry |
| Scenario | Declare preconditions and required predecessor/fixture; assert UI plus independent effect; support the affected slice where it can run honestly |
| Evidence writer | Preserve input/output identity, result/limits and captured bytes; reject source/evidence path overlap |
| Finalizer | Close pending work, settle driver requests, observe owned exits and record cleanup on success, assertion failure, timeout and interruption |

Maintain one documented orchestration entry for launch → selected scenes → evidence → cleanup. Expose only useful options such as the supported executable/runtime, scenario selection and evidence destination. A selected scene must prepare its real prerequisites or reject an invalid starting state; it must not silently reuse another run's singleton pointer. These are maintenance requirements; inspect current code and evidence before treating each failure path or option as verified.

Keep executable helpers with the application until multiple actual hosts justify a shared tool. The guide owns the method; the runner owns current commands and side effects. After a consolidation, run the smallest representative real scene that verifies changed automation, then check its failure/cleanup path as needed. Guidance link checks alone do not prove runner execution.
