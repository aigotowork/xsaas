# Shared conditional D1 writes

Builds prepared statements and SQL guards for [shared teams](../client.ts) and [personal workspaces](../../../workspaces/repository/client.ts). The callers supply the D1 session, apply permission and capacity policy, and execute their own atomic batches. [Billing eligibility](../../../billing/repository/eligibility.ts) uses the same verified, unsuspended account predicate.

| File | Responsibility |
| --- | --- |
| [index.ts](index.ts) | Public conditional statement builders and guards |
| [client.ts](client.ts) | Team and membership writes, invitation transitions, cap and eligibility guards, and uniqueness error detection |
