# Starter Admin application

Read [the shared Admin guide](../../../packages/saas-admin/AGENTS.md) and follow root [AGENTS](../../../AGENTS.md#check-scope-and-ownership) for task-scoped checks.

`src/app.tsx` exports `StarterAdminApp({ locale })`; both `dev/main.tsx` and the production host render it. `src/routes.tsx` selects shared feature contributions and is the place to add product-owned management screens. Never import the dev launcher from production or call `createRoot` below the host React tree.

Use the selected starter HTTP composition and its real cookie session. The Vite proxy preserves browser origin/host; authorization is enforced by each operation. Keep native Studio/mail/auth protocols on their host routes. Manifests and TS project files are tooling-owned; run execution and generation through the selected application commands.
