# Application ownership

Read root [AGENTS](../AGENTS.md), [workspace structure](../docs/development/structure.md), and the selected application's local guide. Each app owns product configuration, host, client/admin composition, business extensions, commercial definitions, content, generated outputs and database history.

Select the application through the canonical tooling context. Do not infer it from cwd, the first Wrangler resource, or a default starter path. Root convenience commands may explicitly select starter; generation, fixtures, caches, artifacts and deployment must retain the same selected identity.

Reuse shared packages instead of copying the SaaS implementation. Product/Admin SPAs use the same pure React source in standalone Vite and the Vinext host, with canonical cookie HTTP for business operations. Entry authorization and operation authorization remain independent. Preserve existing URLs unless explicitly changed.

Never split, reorder or regenerate existing migration lineage merely to change source ownership. Generated outputs follow their canonical input and selected application context. Secrets remain private.

For task paths (new application, app-only operation, shared capability, database change), use [task recipes](../docs/development/task-recipes.md). Each application's local guide owns its business boundary and fixtures.
