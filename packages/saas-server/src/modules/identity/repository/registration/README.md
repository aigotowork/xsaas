# Registration and proof account storage

Reads the indexed blocklist for new registrations and invitations. [Registration composition](../../../../composition/identity/registration.ts) binds the shared policy to this lookup; Starter and Fieldnotes also select it in native Auth. [Email proof composition](../../../../composition/identity/email-proofs.ts) uses the account lookups on the same D1 session as the proof adapter. Better Auth still owns proof validation and redemption.

| File | Responsibility |
| --- | --- |
| [index.ts](index.ts) | Public blocklist and proof account factories and the blocklist contract |
| [contracts.ts](contracts.ts) | Blocklist read used by registration policy |
| [client.ts](client.ts) | Indexed blocklist match and minimal account facts for native proof reads |
