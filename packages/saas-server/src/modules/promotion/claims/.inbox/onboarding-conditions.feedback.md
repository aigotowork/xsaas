---
schema: document
status: active
description: 首次验证组合资格和Core领取需共用已发布条件选择器。
---

Consumer: [onboarding/policy.ts](../../onboarding/policy.ts), owner `lefoza`; provider owner `zipune`.

Original issue: Core `qualificationFailure` and onboarding offer composition repeated registeredAfter/registeredBefore/productRefs conditions. Both need `promotionConditionsFailure({conditions,registeredAt,productRef})` from claims/policy.ts to keep one predicate. Onboarding must exclude an ineligible default offer before deciding whether that default excludes referral stacking. Acquisition-window SQL snapshot remains the first-verification authority, and Core still enforces atomic financial admission under D1 guards.

Resolved: provider exported the selector and uses it in qualificationFailure; onboarding now consumes the same native function. Core separately preserves nonpayment enrollment→claimId linking while honoring frozen acquisition terms.

Related implementation/evidence: [.controller engagement Task](../../../../../../../.controller/promotion/tasks/engagement.md).
