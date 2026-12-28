# Fieldnotes verification

These suites select the actual Fieldnotes app and isolated resources. The [App entry](../README.md) owns normal development; the entries below explain each test layer.

| Entry | Responsibility |
| --- | --- |
| [Unit](unit/README.md) | Notes rules behind explicit ports |
| [Integration](integration/README.md) | Worker, D1 and R2 with native cookie RPC |
| [E2E](e2e/README.md) | Combined preview and standalone browser coverage |
| [Fixtures](fixtures/README.md) | Staff setup for isolated browser state |
