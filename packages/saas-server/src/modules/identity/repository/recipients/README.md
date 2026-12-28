# Verified recipient storage

Supplies the current verified email address for a user and resolves an exact address only when it matches one verified user. [Starter mail composition](../../../../composition/communications/email.ts) and [Fieldnotes mail](../../../../../../../apps/fieldnotes/server/email.ts) supply the App's D1 session. Delivery policy and address normalization belong to the email caller.

| File | Responsibility |
| --- | --- |
| [index.ts](index.ts) | Public recipient lookup factory |
| [contracts.ts](contracts.ts) | Internal verified-address lookup contract |
| [client.ts](client.ts) | D1 projections and bounded uniqueness check |
