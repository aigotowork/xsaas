# Billing model

Pure Billing values shared with persistence and other domains. These values describe domain facts; they do not inherit database row or transport shapes.

| Path | Responsibility |
| --- | --- |
| [index.ts](index.ts) | Named pure model exports |
| [source-asset.ts](source-asset.ts) | Source grant amount, active window, revocation and cumulative reversal facts |
| [team-subscription.ts](team-subscription.ts) | Staff-visible local subscription risk facts |
| [ledger.ts](ledger.ts) | Pure grant, bucket, operation and optimistic version snapshots |
| [commerce.ts](commerce.ts) | Canonical purchase snapshot, immutable fact receipt and checkout link |
| [subscription.ts](subscription.ts) | Subscription team facts and conditional mirror values |
| [payment-history.ts](payment-history.ts) | Buyer ownership and resumable history state/checkpoint |
| [audit.ts](audit.ts) | Staff-visible stored event projection |

These declarations do not derive from Drizzle rows or concrete factory return types. Promotion consumes Billing-owned values rather than maintaining copies.
