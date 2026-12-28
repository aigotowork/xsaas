---
schema: document
description: Run an external TUI command through termwright and retain bounded terminal-visible checkpoints.
---

# Black-box terminal testing

Use this route when the target is an external command and the question concerns keyboard interaction, visible text or a saved terminal image. It works without target source imports, framework hooks, a browser or a visible terminal window. Keep the application's scenario and expectations with its owner. Use the existing Ink/DevTools route when the question requires components or application state.

The current prepared tool is termwright v0.2.0 for macOS arm64. Prefer a fixed size per session. Its resize API changes the child PTY size but leaves the captured parser size unchanged in the verified release. Use the existing PTY+xterm route for dynamic resize claims. Starting a new session at another size is a separate startup case.

## Choose authored execution, recording or raw exploration

For meaningful step receipts, automatic success/failure text/cells/PNG, incremental Agent recording, draft export and offline reading, use the [terminal scenario CLI](../../../../harness/method-tools/evidence/README.md). Its README defines `run`, incremental NDJSON `record`, `draft` and `report`. `run` and `record` share one operation/capture core; `draft` and `report` read retained facts without acquiring a terminal. `report` uses the existing checkpoint CLI.


The scenario CLI deliberately supports `type`, `press`, `hotkey`, text waits and text assertions. One meaningful step may contain several micro-actions and ends with independent capture attempts, including after failure. Use the raw termwright recipes below for lower-level exploratory protocols outside that subset; they retain their original artifact and failure limitations. Do not pass a termwright steps file directly to the scenario CLI: copy its owned scenario example with stable step IDs and explicit expectations.

Keep the selected plan, actual journal and step receipts distinct. An intent or lost response does not authorize replay. The recording channel's `step`/`finish`/`cancel` controls are separate from target input; drain its NDJSON output, use a finite scenario deadline and close the original process. An exported draft with unresolved operations or expectations requires explicit editing before a fresh run. Incomplete historical steps remain incomplete; a saved run never restores old PID/socket authority.

## Prepare and discover

Select a prepared independent evidence installation (source preparation belongs to its private recipe):

```sh
EVIDENCE_ROOT="/absolute/prepared/observable-evidence"
TW_ROOT="$EVIDENCE_ROOT/termwright"
TW_BIN="$TW_ROOT/release/termwright"
"$TW_BIN" --version
"$TW_BIN" info capabilities --json
"$TW_BIN" info steps --json
"$TW_BIN" info protocols --json
"$TW_BIN" fonts
```

The formal [evidence package](../../../../harness/method-tools/evidence/README.md) owns preparation and support. Use a prepared package or its private snapshot recipe if the binary is missing; do not prepare or load dependencies from the research tree. Other platforms require a separately verified native selection. Actual `info`/help owns executable syntax.

## Run a finite scenario plan

Save this complete plan as `terminal-plan.json` in the consumer's directory. It starts one harmless shell, waits for its prompt, then verifies that the child received the input:

```json
{
  "formatVersion": 1,
  "scenario": {"id": "echo-input", "title": "Child receives input", "purpose": "Observe one explicit input round trip"},
  "session": {"command": ["/bin/sh", "-c", "printf 'READY\\n'; read -r value; printf 'GOT=%s\\n' \"$value\"; read -r finish"], "cwd": ".", "cols": 80, "rows": 24},
  "steps": [{"id": "received", "title": "Input reaches child", "expected": ["GOT=hello is visible"], "actions": [
    {"waitForText": {"text": "READY", "timeoutMs": 2000}},
    {"type": {"text": "hello\n"}},
    {"expectText": {"text": "GOT=hello", "timeoutMs": 2000}}
  ]}]
}
```

```sh
python3 -B "$EVIDENCE_ROOT/terminal-scenarios/terminal-scenarios.py" validate ./terminal-plan.json
python3 -B "$EVIDENCE_ROOT/terminal-scenarios/terminal-scenarios.py" run ./terminal-plan.json \
  --out ./terminal-runs --timeout 10
```

Read the returned run's original plan, journal, step receipts, artifacts and cleanup. Open the saved PNG before making a visual judgment. `run` attempts text/cells/PNG after each meaningful step, including failures. Output belongs outside the installation. Adapt the command/cwd/env, dimensions, steps and expectations to the feature's authorized data. Do not use old PIDs or session sockets as new authority.

For lower-level exploration beyond this plan subset, the packaged binary also exposes `run-steps --trace PLAN` and daemon methods. These are upstream formats, not terminal scenario plans; the caller owns a new artifact directory, finite deadline, subprocess handles and cleanup. The historical `run-steps.py` envelope is not a current tool dependency. Prefer the formal scenario runner when its supported operations fit.

## Wait and retain useful evidence

Wait for a named visible condition after the action, with an explicit timeout. A `type`/`press` response confirms a write, not application consumption. A condition already present before the action may prove nothing about the transition. `notExpectText` and `notExpectPattern` are immediate checks; use the corresponding `waitFor…Gone` steps for eventual disappearance.

`waitForIdle` only compares screen text. It can return during colour, cursor or style changes; it is not proof of completed rendering, loading or effects. Do not replace a meaningful condition with fixed sleeps. A black-box visible condition is weaker than an application revision/completion signal; record that limit.

For direct upstream `run-steps`, the following output policies differ from the formal scenario runner’s per-step capture:

| Output | Actual meaning |
| --- | --- |
| `always` | Text and cell JSON after each successful step; retain failure text/JSON when an action fails |
| `onFailure` | Failure text/JSON only; successful screenshot steps still produce their named PNG |
| `screenshot` | Explicit PNG at that step; neither mode automatically captures a failure PNG |
| `--trace` | Step name, duration, before/after text hash and error; keep the original plan for parameters and expectations |
| Caller-owned process receipt | Record process outcome, deadline/close errors and bounded cleanup observations; an outer timeout can occur before upstream artifacts exist |

Give each attempt a new parent directory. The upstream artifact name has only second precision and may otherwise overwrite a retry. Save screenshots at meaningful checkpoints before assertions likely to fail. Such a PNG is a preceding checkpoint, not an automatic image of the later failure. If an exact failure PNG matters, use an owned daemon and request it after the failed condition, before cleanup; record capture failure separately.

Text, cell JSON and PNG are sampled sequentially, without a common revision barrier. A screenshot is a locally rasterized cell grid, not OS pixels. Retain dimensions, font/render route and capture ordering. Current limitations include lost combining marks, missing glyph fallback, omitted cursor drawing and incomplete style rendering. Inspect an image before attributing a mismatch to the target. Text/JSON can preserve a CJK character that the PNG font cannot draw.

The API exposes the current viewport, not raw PTY history or exported scrollback. When raw output or higher fidelity is required, select the existing PTY+xterm tool rather than labelling this projection as a transcript.

## Use the daemon for exploratory or protocol-specific steps

For operations outside the scenario subset, use the packaged binary's public interfaces from an explicitly owned finite driver. The driver must retain requests, text/JSON/PNG and cleanup, bind its own command and private socket, and never connect to an existing user terminal:

```sh
# The caller starts this foreground daemon with an owned subprocess handle.
"$TW_BIN" daemon --socket "$TW_SOCKET" --cols 80 --rows 24 -- /absolute/command arg
# After bounded socket readiness, issue one request at a time:
"$TW_BIN" exec --socket "$TW_SOCKET" --method handshake
"$TW_BIN" exec --socket "$TW_SOCKET" --method wait_for_text \
  --params '{"text":"READY","timeout_ms":2000}'
"$TW_BIN" exec --socket "$TW_SOCKET" --method screen --params '{"format":"json"}'
"$TW_BIN" exec --socket "$TW_SOCKET" --method screenshot \
  --params '{"font":"Menlo","font_size":16}'
"$TW_BIN" exec --socket "$TW_SOCKET" --method close
```

`TW_SOCKET` must be a unique, short path in the caller's private runtime directory. The screenshot result contains `png_base64`; the driver decodes and saves it. Mouse and raw bytes use daemon methods, not step-file actions. `type` does not wrap bracketed paste automatically. SGR mouse bytes do not prove the target supports mouse interaction.

The daemon serves one connected client at a time. Disconnect that client before using another `exec` or `run-steps --connect`; a second client cannot interrupt a blocked first request. Bound each client operation from the caller as well as using wait timeouts.

## Interpret, connect and close

Apply the existing scenario/checkpoint method. Record scenario/run/step identity, target command and version when known, cwd/env selection, initial size, action and wait expectation, tool version/path, artifact references and missing evidence. Keep terminal state (cells/cursor/size) distinct from application state. Mark unavailable component trees, business identity or internal state as unavailable; authored region descriptions remain annotations.


Stop input, request `close`, await the original daemon/child termination and record remaining resources. In the tested release `close` normally replies with `error.code=closing`; preserve it rather than treating it as either a clean child exit or an unexplained test failure. `status`/`wait_for_exit` use reader EOF/error, so their exit code is not the child's actual status. Keep independent owner evidence for child exit and effect success.

A raw driver must try private-socket close and then terminate only its original parent handle after a bounded wait. Preserve any timeout, forced kill or remaining process evidence; do not silently report success. Remove only the owned runtime paths, retaining the run evidence. Do not reuse saved PIDs to clean a later session.

This route adapts the discovery/daemon and steps/artifact methods from [termwright-tui-testing](../../../../.sketches/discussions/build-tui-understanding/repos/termwright/skills/termwright-tui-testing/SKILL.md) and [termwright-tui-testing-focused](../../../../.sketches/discussions/build-tui-understanding/repos/termwright/skills/termwright-tui-testing-focused/SKILL.md), inspected at commit50fd1703. These upstream links are attribution and optional detail; the required operating steps are above and in the formal evidence package usage. See the historical [research decision](../../../../.sketches/discussions/build-tui-understanding/research/termwright.md) when reconsidering adoption or upgrading the tool.
