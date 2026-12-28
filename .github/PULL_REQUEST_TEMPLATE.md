## Summary

<!-- Describe what this change does and why. -->

## Affected Applications / Packages

- [ ] `apps/starter`
- [ ] `apps/example`
- [ ] `apps/fieldnotes`
- [ ] `packages/*`
- [ ] `docs/*` / tooling

## Verification

- [ ] Task-scoped checks (`pnpm check:changed --file ...` or targeted `pnpm test:unit ...`)
- [ ] Generated outputs refreshed (`pnpm app --app <id> generate`) if contracts or i18n changed
- [ ] Migration SQL and snapshot diff reviewed (no table rebuilds) if schema changed
- [ ] Documentation links verified (`pnpm run docs:check`) if docs changed

## Notes / Unverified Wider Impact

<!-- List any wider gates deferred to integration owner or CI. -->
