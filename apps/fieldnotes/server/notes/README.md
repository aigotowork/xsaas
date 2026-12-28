# Personal Notes service

[service.ts](service.ts) applies workspace access and revision rules; [contracts.ts](contracts.ts) defines storage and authority ports. [repository.ts](repository.ts) persists to Fieldnotes D1, with workspace-scoped revision checks. [procedures.ts](procedures.ts) adapts the native [Notes contract](../../contracts/notes.ts).

[App assembly](../workspace-context.ts) checks the verified actor's live personal membership. [Tests](../../tests/README.md) cover the domain and its native transport.
