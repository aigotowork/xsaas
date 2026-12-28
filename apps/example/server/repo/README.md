# Library persistence

[index.ts](index.ts) exposes the application-owned repository factory to [invocation composition](../workspace-composition.ts). [library.ts](library.ts) implements the domain's [LibraryRepo](../library/contracts.ts) with an explicitly supplied D1/Drizzle session and the [app schema](../../db/library-schema.ts).

Every lookup and conditional write includes workspace identity. Uniqueness is enforced by the workspace/content index; update/delete use revision CAS. This repository writes only the app table. Authorization and content visibility remain in the [library domain](../library/README.md). Real storage coverage is in [integration tests](../../tests/integration/README.md).
