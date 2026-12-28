# Promotion preview boundaries

[promotion.fixture.ts](<promotion.fixture.ts>) supplies native synthetic campaign, reward, discount-operation and issuance receipts. [admin-promotions.actions.preview.ts](<admin-promotions.actions.preview.ts>) controls generated Actions only through the existing shared Storybook host. Real safe-action hooks, native schemas and synthetic sessionStorage remain active; D1/provider effects are excluded. Actual scenario entrypoints are linked from the [component owner](<../README.md>).
