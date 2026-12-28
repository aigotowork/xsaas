# Account

[model.ts](model.ts) owns the safe native `SessionUser`, `SessionMembership` and `SessionCustomRole` facts consumed by Identity and Account repositories, plus the minimal `SelfSessionView` for the cookie-only self-session browser read. Its transport projection preserves existing parsed browser/device/OS details and native optional metadata while omitting raw UA, IP, principal, workspace and credential fields. The public session DTO remains independently declared by its existing contract.

[access.ts](access.ts) owns the identity-only access contract also used by stored locale preference, independently of profile/CMS effects. [contracts.ts](contracts.ts) owns `AccountService.profile`, `AccountService.sessions` and
`AccountRecovery`; [ports.ts](ports.ts) declares their required identity, Repo contracts, clock,
CAPTCHA and post-commit capabilities. Factories select no global service or request resources.
[Application composition](../../composition/identity/index.ts) supplies primary D1 and the
current native authentication authority per request/task. [Account Repo](repository/README.md)
owns the unique persistence interfaces, queries and batch implementation.

Profile writes read the previous safe projection and update names in one D1 batch. The resulting
projection contains boolean verification and its original `emailVerifiedAt`, never credential
hashes. Author invalidation and session/principal refresh each handle their own failure after the
write; neither reports a committed profile as failed. `profile.setUserLocale({locale})` preserves
optional identity: anonymous calls succeed without storage, signed-in calls update only their own
preference, and storage failure propagates. Only the existing client locale writer changes cookies.

[locale.ts](locale.ts) owns that same preference capability for both the full profile and selected locale composition. The preferences procedure consumes the pure `AccountProfile` contract; it does not install the full Account factory or CMS effects. The native [locale procedure regression](../../../../saas-vinext/src/i18n/locale-actions.test.ts) retains signed-in/anonymous/unsupported-locale cases and adds storage-failure refusal; source coverage still requires central execution.

Sessions are authoritative Better Auth D1 rows. Listing selects only the owner's unexpired rows,
newest first, maps native dates/metadata and marks the real current session ID without exposing a
token. Revocation predicates both session ID and authenticated owner. Platform lifecycle is supplied
by [application/identity/session-lifecycle](../../composition/identity/session-lifecycle.ts), backed by
[native session lifecycle](../identity/sessions/README.md). Workspace selection uses the Teams/Workspaces policy;
business permission checks remain live D1 decisions. Browser reads retain native signature,
verification, ban and lifetime checks; no KV session/hydration model exists alongside them.

`createAccountRecovery({auth,captcha})` uses the required native Better Auth endpoint capability.
`resetPassword` redeems its native proof, replaces the credential-account password and preserves
native session revocation. `forgotPassword` keeps CAPTCHA before trusted headers and native
request-reset. `verifyEmail` requires trusted request/response ports and applies native response
headers before mapping an error, retaining cookies even on native refusal. These are transport
capabilities, never untrusted command fields. Auth owns proof expiry, persistence and redemption;
there is no application reset token store or user-level password hash.

HTTP and generated Actions invoke the same stateless authentication procedure with required
`{operation,recovery}` context; me procedures receive `{operation,account}`. The existing
`operationMiddleware` shares admission with its transport. Canonical `publicContractDomains` and
the browser binding registry own generation; this module adds no registry, generator or alternate
Action implementation. Integration of late canonical callers is owned by Edge and the assigned
Action rollout worker, as recorded in the original Task.

[ban.ts](ban.ts) provides pure suspension policy; [administration](administration/README.md) owns
staff account/ban/blocklist/credential work. [Auth](../identity/auth/README.md) owns registration refusal
and native authentication. Profile, recovery and session tests inject their native dependencies;
focused lifecycle tests exercise actual SQLite SQL without claiming Cloudflare D1 acceptance.
Original real D1 and journey assertions remain in `tests/integration` and `tests/e2e`. Current focused evidence is recorded in the
[Repo rollout task](../../../../../.controller/engineering-governance/tasks/repo-identity.md).

[Storage declarations](storage/README.md) own the append-only ban audit table; the application's schema selection and immutable migration history remain separate inputs.
