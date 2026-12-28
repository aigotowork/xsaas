# Account profile and session storage

Persists the signed-in user's profile and locale preference, and lists or revokes live sessions scoped to that user's ID. [Identity composition](../../../../composition/identity/index.ts) supplies the request's D1 session; [locale preference](../../../../composition/identity/locale.ts) selects this storage without loading staff account tools. The Account service owns user admission and post-write effects.

| File | Responsibility |
| --- | --- |
| [index.ts](index.ts) | Public factories and their type contracts |
| [contracts.ts](contracts.ts) | Profile update results and owner-scoped session operations |
| [client.ts](client.ts) | Before/after profile batch, locale updates, and session queries and deletes |
