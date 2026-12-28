---
schema: document
description: Versioned catalog definitions and release workflow
---

# Versioned catalog definitions and release workflow

> [Module entry](../../packages/saas-server/src/modules/billing/catalog/README.md) · [Domain guidance](README.md)

[contracts.ts](../../packages/saas-server/src/modules/billing/catalog/contracts.ts) owns native data contracts, [schemas.ts](../../packages/saas-server/src/modules/billing/catalog/schemas.ts) parses definitions and drafts, and [registry.ts](../../packages/saas-server/src/modules/billing/catalog/registry.ts) validates references and semantic identities. [resolve.ts](../../packages/saas-server/src/modules/billing/catalog/resolve.ts) owns package and grant combination; [pricing.ts](../../packages/saas-server/src/modules/billing/catalog/pricing.ts) owns integer quotes. Runtime [index.ts](../../packages/saas-server/src/modules/billing/catalog/index.ts) eagerly bundles the JSON files with Vite; it never reads files or git in the Worker.

Canonical definitions are `apps/starter/catalog/<collection>/<id>/<revision>.json`, with collections `entitlements`, `wallets`, `packages`, `products`, and `meters`. Each file contains one definition. `apps/starter/catalog/manifest.json` lists published paths grouped into releases and selects fixed product revisions for new sales. It contains no duplicate rule content. A release and its definitions are append-only. Sales can change without changing existing purchases, subscriptions, grants or quotes.

Every reference includes an ID and revision. Missing definitions throw `catalog_unknown_definition`; an unknown paid product never becomes Free. A semantic ID retains kind, scope, unit and quota period across revisions. Changing bytes to messages, a workspace benefit to a resource benefit, or a monthly quota to a daily quota requires a new ID. Numeric amounts and price strategies may change in a new revision. Prices use integer currency minor units; wallet and usage amounts use integer smallest units, bounded by their definition's `maximum`. Overflow fails before precision can be lost.

Feature grants union. Capacity and compatible period quotas combine as the maximum base plus the sum of additions, using `combineGrantAmounts` from [amounts.ts](../../packages/saas-server/src/modules/billing/catalog/amounts.ts) in both catalog and ledger. Use `normalizePackageEntitlements` and `combineGrantedEntitlements` for package previews and normalized ledger grants; consumers must select the authorized target and active compatible quota window first. Credits remain separate source grants, preserving schedule, expiry and effect identity for the ledger. Passing several quantities multiplies each recipe amount before combination. Product quantities additionally enforce the released product cap.

Meters have one bounded usage unit and zero or more `credit` or `period_quota` debits. Both use the shared `flat`, `per_unit`, or rounded-up `block` strategy. Zero usage costs zero. Empty debits allow a free feature-gated operation. Quotes include exact meter and balance definition revisions, units, required features and quota period policy. The trusted service selects concrete quota periods; callers cannot supply them. Reservations retain those periods and the original meter revision through settlement. A package or top-up does not implicitly change an operation's meter.

`resolveLegacyPackages` maps existing plan/add-on snapshots to their original revision-one products, including yearly pricing. It does not consult new sales. The caller supplies the existing subscription lifecycle access decision; inactive known subscriptions use the original Free baseline. Native purchases keep their own exact refs. Baseline packages are read-only facts and are never persisted as an additional grant.

## Add a document-processing product

1. Add `entitlements/document.export/1.json` as a resource-scoped feature (`resourceType: "document"`), and optionally a capacity or period quota with an explicit integer unit/maximum. Register the document ownership/counting adapter in the access layer. The catalog does not query resources.
2. If consumption needs credits, add a resource-scoped wallet with its own semantic ID, or choose workspace scope consistently for both the entitlement and wallet. A package cannot mix incompatible target scopes.
3. Add `packages/document-export/1.json` with effects referencing those exact versions. Use `grant_window` for a finite manual or one-time entitlement; `subscription_access` for subscription benefits. Credit effects state eligibility, payment-once or recurring schedule, and expiry. Commerce owns UTC anchor and coverage calculation.
4. Add `meters/document.export-operation/1.json` if operations consume quota or credits. Specify `usageUnit`, explicit debit refs/strategies, and `requiredFeatures`. Implement the actual operation and trusted usage collector in the owning business module. Adding JSON does not invent an endpoint or execute a script.
5. Add `products/document-export-once/1.json` with `kind: "one_time"`, integer `price.amountMinor`, currency, package/meter refs and `maximumQuantity`. A subscription additionally requires `price.interval`; billing cadence and credit-grant cadence are independent.
6. Append a new manifest release listing these paths. To offer the product, add a sale selection and configure a verified account/mode/Product/Price binding in the commerce-owned registry. Missing bindings block purchase; they do not alter the published product. No per-product TypeScript registration is required.
7. Run `pnpm billing:catalog:check` and the catalog unit tests. Later edits add new revisions/files and another release; retain every old file and reference. Existing subscriptions never migrate automatically.

## Drafts and release verification

Admin create/clone/validate/export helpers in [drafts.ts](../../packages/saas-server/src/modules/billing/catalog/drafts.ts) all use the same release schemas and full registry reference checks. A draft contains the five definition collections and `schemaVersion: 1`. `exportCatalogDraftFiles` returns canonical paths and JSON for each new definition; add their paths to a new manifest release. A clone selects a new revision and leaves every dependency fixed until explicitly changed. Unresolved template refs must be selected before export. Export does not publish or write production data.

`node packages/tooling/src/billing-catalog/check.ts` defaults to git `HEAD` for local uncommitted changes. CI selects its previous source with `--baseline-ref REF` or `BILLING_CATALOG_BASELINE_REF`. A valid ref without a catalog is an initial release; an invalid ref fails. Git history must retain every original definition file. The checker compares original JSON fields and references, including manifest release membership; formatting and object key order are immaterial. It supports the actual earlier inline git layout only when reading historical build baselines, preserving those original rules after extraction to files. No checksums or hashes are used.

Without git, `--baseline-file PATH` accepts a retained original `{manifest,sources}` snapshot, where `sources` maps canonical relative paths to original JSON objects. `loadCatalogSources` in the same script creates that snapshot from the authoritative files. Never edit it to bypass a failed release check. Neither the baseline loader nor filesystem imports enter runtime code.

## Reference examples

The initial catalog preserves Free/Pro/Enterprise seat/project limits, monthly/yearly prices, trials and the extra-seat add-on. `credits@1` uses integer `credit` units; `credits-500-entitlements@1` grants 500 non-expiring purchased credits. Product `credits-500@1` demonstrates one-time integer pricing and is off-sale until an operator explicitly selects and binds it.

The separate off-sale `reference-examples` release supplies `reference.operation-access@1`, `reference.monthly-operations@1` (integer operations, calendar UTC month), and `reference-operations-entitlements@1` (feature, 100 base quota, and 100 explicit credits expiring after 30 days). `reference.operation-meter@1` consumes quota and credits; `reference.quota-only-meter@1` consumes quota alone; `reference.free-meter@1` checks the feature without charging. These definitions support local preview/manual-grant and collector acceptance. They grant nothing automatically and expose no business endpoint.

The separate `promotion-reference-examples` and `promotion-reference-onboarding` releases add four unlisted packages: `promotion-reference-credit-unit@1` grants one explicit credit expiring after two days, `promotion-reference-credit-7d@1` expires after seven days, `promotion-reference-trial@1` grants the reference feature for an explicit window, and `promotion-reference-trial-quota@1` adds the existing monthly quota without credits. They reuse existing wallets/definitions and add no products, sales or automatic grants. Quantity, finite schedules, trial windows and the monthly quota boundary are documented in [Promotion rewards](../promotion/rewards.md).
