# Private browser contracts

[Server selection](../server/contracts.ts) binds these declarations to native procedures and drives generated browser transports. Password and registration contracts come from shared Identity.

| Entry | Responsibility |
| --- | --- |
| [notes.ts](notes.ts) | List, create and revision-checked update schemas |
| [notes-policy.ts](notes-policy.ts) | One list limit shared by response validation and the Notes repository |
| [staff.ts](staff.ts) | Paged staff account-list contract |
| [verification.ts](verification.ts) | Native email proof input and success response |
