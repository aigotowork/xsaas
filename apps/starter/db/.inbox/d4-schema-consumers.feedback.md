---
schema: document
description: D4 schema additions must update the database dictionary and explicit SQL fixture columns
---

# D4 schema consumer alignment

Resolved by promo-zulupe on 2026-11-02. The additive issuance actor/key fields were present in the schema and generated migration, but omitted from `dictionary/promotion.ts`, all three dictionary locale field catalogs, and two positional claim fixtures. Full merged-root unit reported 14 related failures; the missing dictionary metadata also prevented constructing the management database dictionary and graph.

The fix adds both field meanings, explicitly documents legacy NULL identities and the logical user reference, and names the original eight fixture columns without changing caps/time assertions. Existing dictionary/graph/claims tests and the unchanged billing guard now pass 97/97 in a serial focused run. The original full failure remains recorded; a new full run is still required.

A schema change is ready only when its actual consumers are connected: migration, dictionary/locales, native stores, generated contracts where relevant, and SQL fixtures. Reuse existing dictionary completeness tests rather than adding a second field inventory.

Evidence: `/tmp/xsaas-promotion-final-validation-20261101/unit-d4-c3-root-full-1.log`, `unit-d4-schema-consumers-root-1.result.json`, and `main-d4-c3-source-staging/d4-schema-consumers-main/actual-absorption.json`.
