# Promotion issuance scenario population

Observed in `integration-d4-c3-root-full-1.log`: the current native Cloudflare runner retains D1 rows between cases in the same file. The initial SDK scenario correctly retains two original batches; six later cases failed at whole-table-empty assertions, after their native authorization and refusal expectations had succeeded.

`promotion-code-issuance-recovery.test.ts` now scopes the corrected proposal to its campaign. Permission refusal cases compare the complete batch/code populations before and after the request, preserving the stronger no-write invariant even with historical rows. No global cleanup, product rule, role/scope expectation, command key, financial assertion or timeout changed.

Actual execution and current acceptance belong to [.controller/promotion/verification/controller.md](../../../.controller/promotion/verification/controller.md); the original complete failure is retained. This is a fixture responsibility correction, not evidence of a domain isolation defect.
