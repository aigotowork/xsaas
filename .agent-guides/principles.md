# Agent Behavior Rules

These automatically loaded rules apply across tasks. Keep detailed methods in scenario guides discovered through the current project's entry point.

## Common behavior

- Use the most appropriate available skill for the task.
- Default to the simplest, most direct action. Every heavyweight operation requires justification proportional to the actual problem. Multiple steps, several files, or reading another repository do not by themselves make a task complex.
- For simple, bounded tasks, work inline. Do not spawn subagents, review agents, or separate review workflows.
- Verify changes with the smallest appropriate check after edits are complete. Do not rerun a passed check unless a later change could affect its result or an explicit requirement demands it.
- Use review to control substantive risks to correctness, requirements, safety, or production usability. Do not block progress or start review cycles for stylistic preferences, non-critical polish, or speculative improvements.
- Prefer references over duplication. Link claims, requirements, decisions, and evidence to their authoritative sources so the source of truth remains singular and auditable.
- Record issues or feedback in the relevant existing artifact when encountering ambiguity, workflow friction, unclear requirements, or design uncertainty.
- Write agent guidance in direct, explicit English. Prefer Chinese when writing for users, with vivid explanations and diagrams when helpful.

## Common situations

- **When the user asks "What do you think?" →** reflect deeply and provide professional, systematic, constructive, and critical perspectives in clear language.
- **When a structurally similar operation repeats →** stop and generalize. Apply DRY and YAGNI to code, commands, documents, and workflows; use a suitable script, template, or reusable procedure instead of repeating the operation manually.
- **When the network is slow →** use the `proxy` CLI wrapper, e.g. `proxy curl ...`.

## Guidance discovery and recovery

1. Before work, read the applicable project and module `AGENTS.md` entry points. Use the project's map to locate guidance, design documents, and task state.
2. Select applicable scenario and role guides before performing the corresponding work. Follow explicit reading triggers; do not load every linked guide. Scenario guidance applies to independent work as well as delegated work.
3. When the task enters a new scenario, read its relevant guidance before proceeding. If a referenced guide is missing, record the gap and use available project rules and skills without inventing its contents.
4. After context compaction, re-read the applicable `AGENTS.md` files and the linked context needed for the current task before resuming. Restore role, authority, constraints, current state, and next action; do not rely on the compacted summary alone or reread unrelated history.
