---
schema: document
description: Develop and observe terminal UI semantics, state, real output and retained checkpoints.
---

# TUI development and observation

Use for terminal layout, interaction, async refresh, resize and restoration. Start with the product's goal, [feature scenario](../../scenarios/feature-scenarios.md) and contracts. Business identity, relevant state and actual output answer different questions; select evidence that explains the result. Pure domain checks need no terminal run.

Consumers supply command/data authority, steps and expectations. Wait for old state to disappear and new state to appear, or an application revision. Keep original actions, retained observations and cleanup results in the feature’s own evidence.

## Choose one execution or reading route

For Agents, [select the product](../../../../apps/agents/README.md#选择产品与入口): installed Rust HCOM or the independent platform. The old Node HCOM `experiments/agents-tui` consumer is historical.

| Starting point | Short route and complete example | Output and limits |
| --- | --- | --- |
| Developer-owned Ink components and source scenes | [TUI Preview entry](../../../../tools/tui-preview/AGENTS.md) and [current features](../../../../tools/tui-preview/.docs/features.md); use its [browser preview](../../../../tools/tui-preview/README.md#怎样探索一个功能) or [same-scene CLI checks](../../../../tools/tui-preview/README.md#cli-和验证) | Scene implementations and fixtures stay with their consumer. Preview, native and production evidence retain their own scope |
| External command + authored steps | [Native terminal scenarios](../../../../harness/method-tools/evidence/README.md) | Text/cells/PNG and action receipts; no hidden application state or OS pixels |
| Platform state/view seam | [Platform collector and scenes](../../../../apps/agents/platform/tui/observation.md): explicit CLI, consumer and output root | State/regions + raw PTY/grid/PNG; fixture coverage and real effects stay distinct |

Select deeper guidance only for the affected question; research history is not required.

| Situation | Read/apply | Result |
| --- | --- | --- |
| Prepare/diagnose captures or inspect Ink Hooks | [Tools](tools.md); [black-box protocol](black-box-testing.md) for external commands | Dependencies, fidelity and owned cleanup |
| Supply another Ink consumer | [Existing consumer contract](../../../../harness/method-tools/evidence/tui/consumer-contract.md) | Reuse DevTools/PTY/capture; supply state, regions and assertions |
| Change interaction or attach step evidence | [Interaction](interaction.md); [observation method](../../scenarios/observable-feedback.md) | Original identity, meaningful transitions and retained evidence |
| Maintain an Agents TUI | [Platform TUI](../../../../apps/agents/platform/tui/AGENTS.md) | Chosen product's frame, effects and lifetime |

Use stable product identity for actions; component IDs/cells only locate run observations. Readonly inspection grants no input authority. Exclude credentials and unrelated terminals. Prefer existing renderers/seams; a collector or framework fixture does not prove arbitrary app attachment or business success.
