# Native identity evidence and analytics storage

Provides account, session, and authentication evidence to [staff identity composition](../../../../composition/identity/native-identity.ts), and committed identity facts to [Starter Auth analytics](../../../../../../../apps/starter/server/auth.ts). Staff admission is checked by the service; the analytics lookup supplies facts and does not dispatch events.

| File | Responsibility |
| --- | --- |
| [index.ts](index.ts) | Public factories for staff evidence and analytics, plus the staff storage contract |
| [contracts.ts](contracts.ts) | Bounded staff projections and owner-scoped session revocation |
| [administration.ts](administration.ts) | Method, session, event and mail evidence queries without credentials or proof content |
| [analytics.ts](analytics.ts) | Registration and first verification facts from committed rows |
