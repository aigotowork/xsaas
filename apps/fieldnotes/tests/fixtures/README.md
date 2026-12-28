# Isolated browser staff setup

[accounts.ts](accounts.ts) declares test identity inputs. [prepare.mjs](prepare.mjs) checks the selected test state path and opens local bindings; [provision.ts](provision.ts) inserts verified staff. The [browser journeys](../e2e/README.md) use these fixtures for staff, while the Notes owner self-registers.
