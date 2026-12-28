---
schema: document
status: active
description: Concise file-based handoff for authorized delegated work
links: [ ../roles/controller.md, ./task-records.md, ./communication.md ]
---

# Task Handoff

For authorized delegation, prepare a real [task record](./task-records.md) before assigning a new or existing worker. Use actual paths and current authority; an empty placeholder does not assign work. Choose the handoff wording for the situation rather than copying a fixed prompt.

Keep the assignment message focused on the outcome, the worker's role, and the path to its task. Link the applicable project entry and role guide so the worker can restore context, including after compaction. Put background, ownership, constraints, and contracts in the task or its linked sources instead of duplicating them in the message.

For feature/design work, the Task must expose the selected Proposal change and Delivery portion when present, the original model and native contract, any detailed design question to resolve, and who updates which design/contract/model destination. Follow the default [planning decomposition](feature-planning.md#planning-levels) through source links; aggregation stays at its upstream owner. Link a separate receiving Task when shared model integration belongs elsewhere. The worker should be able to recover this from files alone; a link to a broad Roadmap or a message saying “update docs” does not assign that responsibility. Small direct changes can carry the same basis in their existing Task without creating parent files.

Confirm the actual returned identity and readiness, then record the current binding. A launch attempt does not prove that a worker is running. Direct the worker to [communication rules](./communication.md): ordinary progress stays in the task, while actionable dependencies, real blockers, and completion go to the relevant owner. Existing task authority covers routine implementation details; an informational message does not expand the assignment.

For an existing worker, first confirm the prior assignment is closed or durably handed off and its write/resource claims are released. Bind the new Task and restore its outcome, domain contracts, authority and remaining dependencies; prior context does not extend the new scope. Follow the Controller's [context reuse criteria](../roles/controller.md#close-rotate-and-remember) instead of always replacing or always retaining workers.

Use the authorized tool's current help or an available messaging skill for syntax. Continue only useful, non-overlapping work while the worker proceeds. At handoff, identify the callable result, real limitations, completed model/contract updates or the exact contribution awaiting its named receiver, remaining dependencies, and resource cleanup. Keep local Task closure distinct from Delivery acceptance and Proposal design state.
