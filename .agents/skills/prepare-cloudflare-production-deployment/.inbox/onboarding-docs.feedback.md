# Production runbook drift found during template onboarding

The new onboarding route links this skill for direct Cloudflare operations. Its Google instructions still use `/sso/google/callback`; the current native Better Auth route and setup use `/api/auth/callback/google`. The preflight also refers to two root layouts and flat `src/i18n/messages/*.json`, while this repository has one `src/app/[locale]/layout.tsx` and locale/domain catalogs. Palette ownership is now `src/design-system/themes/default.theme.css`.

Update these concrete references before applying the runbook to a new fork. The canonical setup instructions already document the current callback and resource behavior. Keep the skill's account discovery and explicit resource authorization semantics; onboarding is not a second independent provisioning run.

Consumer: docs/getting-started/production.md and .controller/setup/tasks/onboarding.md. No cloud mutations were performed in this task.
