# Check environments

Private admission and unit execution for [`../run.mjs`](../run.mjs). The supervisor owns native exit/deadline/process cleanup; this directory owns the machine queue, per-run cache/temp and lease lifetime. Units read their original worktree and installed dependencies. Public usage and recovery are in the [check entry](../README.md#执行与恢复).

| File | Responsibility |
| --- | --- |
| `launch.mjs` | CLI inputs, admission/supervisor composition and cleanup before release |
| `pool.mjs` | Fixed two-slot FIFO, verified nested credentials, dead-owner recovery and bounded receipts |
| `system.mjs` | Process identities, ancestry, conservative memory admission and internal worker/cache environment names |
| `worker.mjs` | Native installed Vitest with bounded workers, a config loader that avoids shared bundle files, and private cache/temp |
| `pool.test.mjs`, `pool.fixture.mjs` | Small existing-dependency fixtures, real configuration consumption, concurrent execution and subprocess lifecycle regression |

Fixture roots and capacity sampling are programmatic test inputs. The CLI always uses the per-user machine pool. Two admitted units can execute in one worktree; heavy commands reserve both slots and retain the workspace lock. Source edits remain visible, and concurrent installation, generation or tests mutating shared state require separate serialization or owned fixtures. Cleanup removes only the run's cache/temp and metadata.
