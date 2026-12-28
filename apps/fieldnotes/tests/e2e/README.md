# Fieldnotes browser journeys

[fieldnotes.test.ts](fieldnotes.test.ts) covers real signup, captured local mail, verification cookie, personal Notes with conflict recovery, and the combined staff screen. [standalone-dev.case.ts](standalone-dev.case.ts) uses the independent Client/Admin entries.

[global-setup.ts](global-setup.ts) delegates combined lifecycle to the [shared harness](../../../../tests/e2e/README.md). [e2e-environment.mjs](e2e-environment.mjs) and its [declaration](e2e-environment.d.mts) read selected preview inputs. [Fixtures](../fixtures/README.md) provision staff; the Notes owner self-registers.
