---
schema: document
description: Select, run and read TUI observation tools with actual DevTools and terminal boundaries.
---

# TUI tool workflow

Use after selecting a maintained [feature scenario](../../scenarios/feature-scenarios.md) and the judgment it needs to support. Evidence is useful when it explains a step or distinguishes a plausible defect, not merely because another attachment can be collected. Follow the [shared method](../../scenarios/observable-feedback.md) for checkpoint identity, three layers, feedback and historical reading. This guide owns terminal-specific choices; the application owns data, effects and terminal lifetime.

## Select the observation needed

| Question | First useful tool | What remains unproved |
| --- | --- | --- |
| Did selection, draft or async state change correctly? | Existing application snapshots and framework tests | Actual terminal output and pixels |
| What React components, props and Hooks are present? | A development build plus actual React DevTools inspection | Product meaning, precise spatial layout and external service state |
| Can an external TUI command complete a visible interaction at a fixed size? | [Prepared termwright black-box route](black-box-testing.md) | Hidden application state, raw output history, accurate resize and native terminal pixels |
| Can authored and incrementally recorded steps retain inputs, failed scenes and an offline reading path? | [Terminal scenario CLI](../../../../harness/method-tools/evidence/README.md) over the same termwright daemon | Process restoration or arbitrary unsupported protocol operations |
| What did the process actually write and how did the terminal parse it? | An owned PTY and a fixed xterm/headless observer, or an explicitly owned tmux pane | Native terminal fonts/compositor; business result |
| How does saved output look? | Render saved cells to labelled SVG/PNG, or capture a fixed browser terminal | Original OS window pixels |
| Is the target terminal's font, theme or input path correct? | An explicitly selected real terminal window and OS capture/input tools | Hidden state and unobserved transitions |

Use `renderToString` or framework buffers for fast rendering checks, but label their route. ANSI-stripped stdout is not a screen: cursor movement, overwrites and buffer switches matter. Preserve raw output before producing a viewport projection when the collector exposes it; termwright exports the current screen only, so use the PTY/xterm route when raw history is required. Respect cell widths, attributes, cursor, normal/alternate buffer and resize ordering. Clamp text extraction to the observed columns; a backing buffer can retain cells outside the viewport.

## Prepare and run the isolated Ink adapter

The formal [evidence package](../../../../harness/method-tools/evidence/README.md) owns the supported Node/platform versions, pinned dependencies and private preparation route. Select an existing prepared installation or prepare a private snapshot; do not install into the application or research tree, change its lock or use its default business entry.

Import `runScenario` from `@harness/observable-evidence/ink` and pass the consumer-owned scene plus explicit absolute `outputRoot`, `runtimeRoot` and `consumer`. The roots must be disjoint from one another and from the tool installation. The [consumer contract](../../../../harness/method-tools/evidence/tui/consumer-contract.md) defines trusted fixtures, relevant state, semantic mapping and expectations. There is no required research `run.mjs` or symlink setup.

Each execution starts one harmless fixture; only its PTY receives keys. A private loopback connection carries DevTools and controlled fixture completions. It does not discover or connect to the default DevTools port, a user terminal or a Provider. Every new execution creates a new run directory; reading saved JSON/PNG requires no live runtime. Current adapters require a quiescent synthetic fixture and unique inspected component names; real application integration remains a separate consumer-owned task.

If native dependencies are unavailable, record the exact load/ABI/platform failure and continue semantic/frame checks. Do not call string output a successful PTY run. If the task authorizes isolated preparation, prepare only that dependency tree with its explicit native setup; do not repair shared installations on startup.

## Inspect actual React DevTools data

1. Initialize the real backend before importing React and its renderer. Bind it to the owned transport. Keep debugging out of production startup.
2. Confirm renderer registration and actual `operations` messages. A connected socket or `backendInitialized` event alone does not establish a component tree.
3. Request the selected element by the reported renderer/element ID and record the actual `inspectElement` request and `inspectedElement` response. Require `full-data` or explain partial/error/no-change behavior. Retain dehydrated fields as such; do not invent omitted Hook values.
4. Compare the relevant returned Hook/props values with the application's checkpoint and visible output. Add an authored region/role map when needed, explicitly labelling it as design basis and linking it to runtime IDs. A component tree is not automatic layout extraction.
5. Close the original backend/transport and child. Keep historical artifacts independent of the connection.

The adopted adapter uses `connectWithCustomMessagingProtocol` and a small read-only bridge, not a desktop DevTools frontend. Its fixture allows only inspection/protocol/version requests, not DevTools state-edit operations. The protocol decoder is deliberately pinned and fails on unknown operations. It is bounded adapter support, not an arbitrary application inspector.

Two observed compatibility details matter when reproducing it. Ink 7.1.1 registers its reconciler only when constructing an instance with `DEV=true`; a backend connected without registration produced no tree. Its import-time DEV route probes `localhost:8097`, so this fixture loads Ink with DEV unset and enables it only before constructing its instance, after the private backend is connected. This is a version-specific test technique, not a recommendation to alter a production process's environment. DevTools 7 also sends separate Suspense-tree operations for the root; the bridge preserves those raw messages without presenting them as measured terminal layout. Read the lock and original failure evidence before adapting the technique to another version.

Official API basis: [react-devtools-core backend](https://github.com/facebook/react/tree/main/packages/react-devtools-core#backend-api), [Ink 7.1.1](https://github.com/vadimdemedes/ink/blob/v7.1.1/readme.md). The formal package README records the supported pinned versions.

## Capture a correlated checkpoint

Wait for a named state/revision, then wait for renderer output flush. In the owned pilot, a fixture-only OSC marker follows the flush and is consumed by the observer parser; its output sequence fences the grid capture. A separate reply identifies the state snapshot. The application remains quiescent while DevTools inspection completes. Preserve this sequence rather than describing it as an atomic snapshot.

For another application, use its existing completion seam or a narrowly scoped test observation hook. Do not insert debug JSON into user terminal output, treat PTY write acceptance as consumption, or assume a fixed sleep drains async work. If no trustworthy completion seam exists, use bounded visible-condition sampling and state its weaker guarantee.

Inspect the saved image before making a visual claim. In the pilot, positive text checks passed while a resize left stale rows above the new frame. The correction retained state outside the remounted view, awaited unmount before changing PTY/observer size and reconstructed the view at the new dimensions. Check both required content and forbidden remnants. This is evidence for that fixture; it is not a blanket rule to remount all TUI applications or clear their history.

Before applying the adapter to a new consumer, read its [consumer contract](../../../../harness/method-tools/evidence/tui/consumer-contract.md). It saves raw checkpoint facts before consumer assertions; assertion failure retains a failed node and manifest, then rejects with `error.manifestPath` after cleanup. Earlier capture failures preserve only obtained layers. Old symlink-based runs retain their historical identity. Do not label capture success as product success. The independent platform uses its own [state/PTY collector](../../../../apps/agents/platform/tui/observation.md).

## Read, give feedback and close

Read the manifest, semantic annotations, actual DevTools response, app state and grid/image together. Name the failing checkpoint, expected rule, original object, observed difference and evidence references. Distinguish a product defect from a fixture/driver/capture defect. Preserve the failed run and create a new run after a fix; never update an old artifact to suggest it always passed.

Use the formal package's checkpoint/bundle readers for inspect-only reading of compatible saved manifests. Re-rendering requires explicit renderer/font/input versions and a new derived artifact identity. Re-execution needs fresh resources and current action authority; a saved Hook value does not restore a process, socket or request. Do not forward recorded input into a live terminal.

On exit, stop input admission, drain/settle owned work, unmount the renderer, restore original terminal modes, await child exit, close observer/bridge resources, and remove only the experiment's private runtime data. Record unknown cleanup accurately. Raw output and state may contain sensitive text in real applications; choose synthetic fixtures and bounded fields before capture.

## Adapt to non-Ink applications

| Framework/host | Adaptation |
| --- | --- |
| Textual | Use Pilot/run_test, widget queries and selected state; label its SVG snapshot as synthesis. Add a real PTY/window layer only for that claim |
| Bubble Tea | Record the application's Model, selected Msg/Cmd and View; distinguish pure Update checks from command execution and PTY input |
| Ratatui | Use the application's state/events plus widget Buffer or TestBackend; a framework buffer bypasses actual ANSI/PTY parsing |
| Black-box terminal app | Use the [termwright route](black-box-testing.md) for fixed-size command/input/text/PNG steps, or owned tmux/PTY+xterm for its documented fidelity/resize gaps; mark semantic/state layers unavailable where they cannot be observed |

Keep the shared checkpoint questions, not React's private protocol. Framework/version sources and tradeoffs are in the historical [research report](../../../../.sketches/discussions/build-tui-understanding/research/tui-observation.md); consult only the relevant comparison when choosing an unfamiliar framework.
