# Catalog explanations

Each file is `catalog-content/<locale>/<collection>/<id>/<revision>.json` relative to this application's root and explains one exact published catalog definition. [The schema](../../../packages/saas-server/src/modules/billing/schemas/catalog-content.schema.ts) allows only `collection`, `id`, `revision`, `locale`, `summary`, `description` and `usageNotes`. Every string and list is bounded.

Use the same identity and locale in the file and its path. The [registry](../../../packages/saas-server/src/modules/billing/catalog-content/registry.ts) rejects path drift, unknown definitions and extra rule/provider fields. Missing content returns `null`; the console explicitly shows that the current language has no explanation and still renders the original structured rules. It never substitutes another revision or language.

Explanations describe purpose and usage. Prices, quantities, periods, scope, eligibility and debit formulas remain in the app's [catalog](../catalog/README.md); do not copy them into a second rule model or promise unlisted benefits. Existing catalog JSON is immutable. A new rules revision receives its own explanation file after the definition is added; author translated files in every served language where an explanation is available.

Vite bundles the reviewed JSON at build time. Source review and deployment activate it; downloading a rules draft does not publish either rules or explanations. Correcting prose does not change historical purchase terms.

## Locale sources

| Directory | Responsibility |
| --- | --- |
| [en/](en/README.md) | English explanations, grouped by resource category and identity |
| [es/](es/README.md) | Spanish explanations using the same resource and revision identity |
| [zh/](zh/README.md) | Chinese explanations using the same resource and revision identity |
