# Identity persistence

Identity factories borrow a request or task D1 session. The [core entry](index.ts) exposes native storage, live account authority, sessions and maintenance. Select the registration, recipient or observability entries only when the application installs those capabilities. Native Better Auth storage uses its upstream `DBAdapter` protocol directly.

| File | Responsibility |
| --- | --- |
| [authority.ts](authority.ts) | Live role/ban facts for admin and notification access |
| [recipients](recipients/README.md) | Current verified recipient and unique exact verified-address facts for mail composition |
| [sessions.ts](sessions.ts) | Safe user/membership/role facts, owner/live-scoped native session writes, session-cap eviction and usage stamps |
| [registration](registration/README.md) | One uncached indexed blocklist lookup and native proof account facts |
| [observability](observability/README.md) | Bounded staff authentication evidence and committed analytics facts for applications that install Analytics |
| [maintenance.ts](maintenance.ts) | One batch deleting bounded expired session/proof rows |
| [native-storage.ts](native-storage.ts) | Installed Better Auth relations-v2 Drizzle adapter with native schema and no interactive transactions |
| [native-auth.ts](native-auth.ts) | Native identity writes plus Promotion statements in one original D1 batch; atomic last-method guard |
| [native-contracts.ts](native-contracts.ts) | Required prepared-write and current endpoint facts at the native integration boundary |

[Application](../../../composition/identity/README.md) selects Better Auth options/plugins, native endpoint context, proof settings/secret and resources. Core Auth policies consume only erased Repo contracts; they do not construct providers or SQL. Auth retains native proof hashing, legacy lookup and redemption; the read-only [proof composition](../../../composition/identity/email-proofs.ts) creates no mail/analytics/promotion callbacks.

The native adapter's upstream sequential transaction callback is retained, not advertised as a D1 interactive transaction. Registration and first verification continue committing Auth and Promotion facts on the same `db.$client` batch. Passkey deletion receives endpoint identity from application and keeps the single conditional SQL guard against deleting the last usable authentication method.

Native full installation requires registration and Promotion together. Password/session installation supplies neither; its adapter rejects new users and first-verification writes instead of omitting required atomic effects. Ordinary native session/account operations still use the same storage adapter. Endpoint selection additionally rejects uninstalled HTTP and internal API paths at the native auth hook; repository mode is not a substitute for that boundary.
