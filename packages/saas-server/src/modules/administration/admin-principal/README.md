# Live administrator identity

[AdminIdentity](contracts.ts) owns live administrator authority for browser adapters, internal REST,
MCP and internal document admission. [The factory](service.ts) takes the explicit [authority Repo](../../identity/repository/README.md)
and current bearer resolver from [ports](ports.ts); [application assembly](../../../composition/identity/admin-identity.ts)
selects the request D1 session and authenticated principal context. There is no default identity.

Credential admission checks personal audience, then the current account role and ban in one indexed
read, then the required internal scope. A cached credential role never grants authority. Nonstaff
and wrong-audience refusals retain the same neutral detail; only live staff learn which scope is
missing. Any internal scope admits the MCP session/document, including write-only credentials.
MCP passes its original principal explicitly before ambient dispatch exists.

Browser consumers retain their cookie/session gate and inject this identity for the live-role check;
a bearer credential cannot stand in for a browser session. Identity reads are not cached. A failed
store read propagates and never falls back to the credential snapshot. [Native tests](tests/service.test.ts)
cover independent stores, demotion, ban, deletion, audience ordering and explicit MCP admission.
