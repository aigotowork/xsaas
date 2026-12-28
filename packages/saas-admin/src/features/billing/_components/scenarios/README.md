# Billing preview boundaries

Native synthetic facts in [billing.fixture.ts](<billing.fixture.ts>) support owned commerce, catalog, asset and operation stories. [admin-billing.actions.preview.ts](<admin-billing.actions.preview.ts>) exposes typed generated Action substitutes; only the shared Storybook host aliases them. Stories configure exact outcomes after host reset, with no D1 or provider calls. Production rules stay in Billing services and schemas.
