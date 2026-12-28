---
schema: document
status: active
owner: promo-zulupe
description: Real pinned Stripe Charge events omit the optional embedded refund collection.
---

The actual P1r8 partial refund event omits `Charge.refunds`, while independent original provider reads confirm the exact command, successful owned refund, cumulative cash and request key. Preserve those separate proof sources and treat any embedded collection as corroboration. The finite correction, original RED, proof graph and pending verification are maintained in [the owning Task](../../../../../../.controller/promotion/verification/payments/refund-event-proof.md).
