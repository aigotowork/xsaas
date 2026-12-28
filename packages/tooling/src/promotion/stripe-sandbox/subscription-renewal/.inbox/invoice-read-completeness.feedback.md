# Discounted invoice read contract

Owner/action: [invoice read completeness Task](../../../../../../../.controller/promotion/verification/payments/invoice-read-completeness.md), existing headless bizeno; main receives and executes only the financial-domain scope.

Real renewal-r3 passed original event proof but failed `native_money_reconciliation`. Its first paid invoice437/discount63 contains unexpanded Discount IDs; the Sandbox reader omits the expansions already required by native `stripe-reader.ts`/`history.ts`. The normalizer's review result is required. Existing undiscounted-first fixtures cannot reveal that input mismatch.

Align bounded reads and representative discounted-first→undiscounted-renewal fixtures; preserve monetary/identity review guards. Keep request version, raw event version and wall/provider time independent. The original failed run remains ended; its independent provider/native/cleanup records are linked in the Task. No whole-suite or unrelated architecture work is needed.


Main additionally found that original event proof was incorrectly coupled to the latest merged observation ID. The original/history/current-decision responsibilities and state counterexamples are now recorded in payment-renewal.md under Native original evidence and current projection. Production monetary readers, normalizers and referral selectors are unchanged. Latest unit evidence: other seven files204/204; corrected affected native file24/24, preserving all prior RED receipts. Static checks and actual P2/P3 remain separately pending.
