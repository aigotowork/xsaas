# Account persistence

Each account storage capability defines its own contract. Application supplies a primary D1 session; account policies consume erased interfaces and retain authorization and post-commit effects.

| File | Responsibility |
| --- | --- |
| [index.ts](index.ts) | Optional staff tools for bans, blocklists, customer keys and credentials |
| [profile](profile/README.md) | Profile and stored locale, owner-scoped live session listing and revocation |
| [users](users/README.md) | Staff user projections and durable role writes; requires authorized composition |
| [ban.ts](ban.ts) | Conditional ban transitions, bounded history and cleanup selections |
| [blocked-emails.ts](blocked-emails.ts) | Indexed patterns and normalized matching counts; never bans an existing account |
| [api-keys.ts](api-keys.ts) | Customer-only key and immutable-history projections |
| [credentials.ts](credentials.ts) | Credential and raw membership facts; Teams role resolution stays in the Service |

[Identity composition](../../../composition/identity/index.ts) selects factories. [Account policy](../README.md) owns profile error mapping and independent author/session effects; [administration](../administration/README.md) owns ban ordering, live browser authority and role cleanup. No Repo reads request cookies, resolves current identity, or sends email/provider requests.
