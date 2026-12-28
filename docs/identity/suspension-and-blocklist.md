# Account suspension and the registration blocklist

> [文档地图](../README.md) · [领域入口](README.md)

Two staff features that are often confused. Keep them apart:

- **A ban stops an existing account.** `user.bannedAt` is set. The person loses every way to
  authenticate, and the teams they own lose their subscription.
- **A blocklist entry stops a new account.** A pattern in `banned_email` refuses account creation.
  It bans nobody.

This one rule decides every enforcement point below. Adding a pattern must never revoke access, and
banning must never block a domain.

---

## 1. Where things live

| Area | File |
| --- | --- |
| Native auth hooks and session creation | `packages/saas-server/src/composition/identity/auth-server.ts` |
| Browser identity and D1 session operations | `packages/saas-vinext/src/utils/auth.ts`, `packages/saas-vinext/src/utils/session.ts` |
| The shared ban test | `packages/saas-server/src/modules/account/ban.ts` (`isBanned`, `assertNotBanned`) |
| Ban and unban services | `packages/saas-server/src/modules/account/administration/ban.ts` |
| Staff cancellation | `packages/saas-server/src/modules/administration/team-billing-admin/` |
| Pattern parser and matcher inputs | `packages/saas-server/src/modules/identity/auth/registration-pattern.ts` |
| The one blocklist read | `RegistrationPolicy` in `packages/saas-server/src/modules/identity/auth/` |
| Blocklist administration | `packages/saas-server/src/modules/account/administration/blocked-emails.ts` |
| One declaration of the ban decision | `banDecisionFields` in `packages/saas-server/src/modules/identity/schemas/admin-users.schema.ts` |
| Internal API | `packages/saas-server/src/runtime/http/admin/routes/users.ts`, `packages/saas-server/src/runtime/http/admin/routes/blocked-emails.ts`, `packages/saas-server/src/runtime/http/admin/routes/teams.ts` |
| Admin panel | `admin/_components/users/access/user-ban-section.tsx`, `admin/blocked-emails/` |

---

## 2. State on `user`, history in `user_ban_event`

`user.bannedAt` is the enforcement flag. Every chokepoint reads it off a row it already loads, so
it can never be a join.

`user_ban_event` is the record: one row per ban, one per unban. **Nothing in it is ever updated
after its facts are stamped, and nothing is ever deleted.** A ban → unban → ban cycle therefore
keeps every round, which is the shape abuse work deals with. Each row holds the internal reason, the
external reason, the actor, whether a notice was emailed, and how many subscriptions the ban
cancelled.

Reads are always bounded by `USER_BAN_EVENT_PAGE_SIZE`.

---

## 3. The ban order, and why

`banUser` runs eight steps. The order is the part that is wrong-by-default rather than
wrong-by-typo.

1. **Write `user.bannedAt` and append the `ban` event.** D1 has no transactions, so this is durable
   before anything else runs. No later failure may stop the steps after it. The write is guarded on
   `bannedAt IS NULL` and returns the row it changed, so the flip is what decides the transition:
   exactly one call of two concurrent ones writes the event and queues the notice.
2. **Revoke every API key.** All of them, not only the internal ones.
3. **Revoke every OAuth grant.**
4. **Revoke the pending invitations the banned user sent.** Otherwise their outstanding invites keep
   adding members to their team after the ban.
5. **Cancel the subscription of every team they own.** Never a team where they are only a member.
6. **Delete every D1 browser session.** `deleteAllSessionsOfUser` removes the native
   `auth_session` rows. Browser admission also reads the current ban from D1.
7. **Purge the principal caches.** This must come after steps 2 and 3. In the other order a snapshot
   rebuilt between the purge and the revocation outlives its own revocation until the TTL lapses.
8. **Queue the notice, if staff asked for one.** Last, and only ever queued, so it can never fail the
   ban and can never announce a ban that did not land.

Steps 2 through 5 each carry their own `.catch`. One store failing must not skip another, and must
not skip step 7.

Step 8 reports what the queue write did. A rejected write is `queue-failed`, not `queued`, and
stamps no `noticeQueuedAt`: an event row must never claim a notice that nothing will deliver.

Step 5 counts a team as cancelled when Stripe took it, and also when Stripe failed but the retry
job was queued. When the enqueue fails too, nothing will ever cancel that subscription, so it is
counted in `subscriptionCancellationFailedCount` instead and logged with the subscription id. That
count lives on the returned result only; there is no column for it.

**Re-banning repairs.** Steps 2 through 7 are idempotent, so they run on *every* `banUser` call,
including one against an account that is already banned. That repeat pass is the only retry a
failed cleanup step ever gets, because each step only logs its own failure. A repeat writes no
second event row and sends no second notice; it returns `alreadyBanned: true` with the counts the
repeat pass did.

Browser sessions use authoritative D1 state, with Better Auth's cookie cache disabled. The next
browser request checks the current user and session; it does not wait for a KV delete to propagate.
API-key admission also reads the current key and owner from D1.

OAuth bearer identity projections remain separate: they can use KV snapshots for
`OAUTH_GRANT_CACHE_TTL_SECONDS`. Purging those snapshots is eventually consistent, so an OAuth
projection can remain stale until its TTL expires or the delete propagates. This is not a browser
session propagation window.

---

## 4. What a ban does NOT do

These are decisions, not omissions.

- It does not delete the account. Ban is reversible; erasure is a separate feature.
- It does not delete or rename the team, and it does not evict members.
- It does not deactivate the banned user's memberships. Deactivating is not cleanly reversible, so
  an unban could not tell which memberships it had turned off.
- It does not promote anyone to owner, and it does not transfer ownership. A silent privilege grant
  is worse than a frozen team.
- It does not refund anything. Cancelling is not refunding.
- It does not touch `role`. Two guards keep a banned account from ever being an admin account:
  `banUser` refuses to ban an admin, and `setUserRole` refuses to promote a banned account.
  Demotion of a banned account stays allowed. A self-ban is refused too.
- It does not add the user's email to the blocklist by itself. The ban form offers that as a
  separate checkbox, which creates an ordinary `banned_email` row.

---

## 5. Enforcement chokepoints

A ban is only real where it is checked. Every point fails closed.

| Point | File | Behavior |
| --- | --- | --- |
| Browser session | `packages/saas-vinext/src/utils/auth.ts` | Reads the native session and current user from D1 with the cookie cache disabled; a banned user resolves to null |
| Native auth before hook | `hooks.before` in `packages/saas-server/src/composition/identity/auth-server.ts` | Refuses a banned authenticated caller and deletes their sessions before HTTP throttling and endpoint work; `/get-session` shares its raw native lookup with the handler without running native expiry/renewal twice |
| Native session creation | `databaseHooks.session.create.before` in `packages/saas-server/src/composition/identity/auth-server.ts` | Reads the current user from D1 and refuses a missing, banned or unverified user before creating a session |
| Password, passkey and social sign-in | `packages/saas-server/src/composition/identity/auth-server.ts` | Better Auth verifies the credential or provider response; all new sessions pass through the same session-create hook |
| API keys | `packages/saas-cloudflare/src/runtime/kv-api-key.ts` | Reads the current key and owner from D1 on each admission; refuses a banned owner |
| OAuth grants | `packages/saas-cloudflare/src/runtime/kv-oauth-grant.ts` | Checks the bearer snapshot and the D1 rebuild path; KV identity projections retain their separate cache lifetime |
| Admin surfaces | `packages/saas-server/src/modules/administration/admin-principal.ts` | `isLiveAdmin` reads the ban from the same D1 row as the role |
| Role promotion | `setUserRole` in `packages/saas-server/src/modules/account/administration/users.ts` | Refuses to promote an account with `bannedAt` set |
| Password reset | `packages/saas-server/src/composition/identity/auth-server.ts` | Sends no reset email for a banned user; the before hook refuses reset-token consumption for that account |
| Email verification | `packages/saas-server/src/composition/identity/auth-server.ts` | Sends no verification email for a banned user; `beforeEmailVerification` refuses verification |

Credential verification remains Better Auth's responsibility. The session-create hook enforces the
ban before admitting a new session. Password-reset requests keep their neutral response when no
email is sent.

A session creation concurrent with a ban cannot establish a lasting browser-cache bypass: the
next browser request reads the current ban from D1 even if cleanup did not remove that session.
A request already admitted can finish using the state it read; there is no KV browser-session
snapshot that continues authenticating until expiry.

**Deliberately not checked:** `apps/starter/host/src/proxy.ts` and `apps/starter/host/worker-entrypoint.ts`. Neither has a database
context, and the session cookie is opaque to both.

---

## 6. Billing

Banning an owner cancels the subscription of every team they own, immediately. Ownership transfer is
not offered.

This includes the owner's [personal workspace](workspaces.md), whose permanent system-owner
membership participates in the same cancellation path. A shared team they merely joined is excluded;
its paid plan never belongs to the user's personal workspace. Unban retains that personal tenant and
customer history without restoring its cancelled subscription.

The cancel parameters live in `REVENUE_PRESERVING_CANCEL_PARAMS`
(`packages/saas-server/src/modules/billing/subscriptions/model/lifecycle.ts`). Both Stripe defaults are wrong for this path, so both
are stated:

- `invoice_now: true` raises a final invoice covering pending proration items and any un-invoiced
  metered usage. With both flags false Stripe **deletes** pending prorations — money already owed.
- `prorate: false` keeps the default deliberately. Setting it true would credit the customer for
  unused time, which is a pricing policy change, not a bug fix.

**The rule for a fork that adds metered billing:** the ban and cancel paths must bill unbilled usage
and must never credit unused time. Never reach for `clear_usage` on these paths.

The race and orphan cleanups (`convergeOnWinningCheckout`, `discardLosingTrial`,
`cancelOrphanIfPresent`) deliberately pass **no** flags: they cancel an `incomplete` subscription
the customer never used, and invoicing one would bill them for something that never existed.
`settleRecordedSubscription` reads `invoiceOnCancel` from the per-status policy instead.

Consequences the ban form must state in plain words:

- Members of a cancelled team lose paid entitlements at once, even though the period was paid for.
  They are not evicted.
- Cancelling stops automatic collection of every **open invoice of that Stripe customer**, not only
  the subscription's. The debt is not written off; nothing chases it automatically. Finance
  re-enables `auto_advance` per invoice in the Stripe dashboard.
- The Stripe customer, its invoice history, and its saved cards all stay, so an unbanned team can
  subscribe again without a new customer.
- `trialUsedAt` stays set, so a ban-then-unban cycle cannot farm a second free trial.

A Stripe failure never blocks the ban. It enqueues `billing.cancel-subscription`, which is
idempotent and treats `resource_missing` as done.

---

## 7. Unban

Unban restores access. **It restores nothing else.**

| Thing | After unban |
| --- | --- |
| Sign-in | Works again |
| API keys | Still revoked. Create new ones. |
| OAuth grants | Still revoked. Re-consent in each client. |
| Sent invitations | Still revoked. Re-invite. |
| Team memberships | Never touched, so intact |
| Stripe subscription | Gone. The owner subscribes again by hand. |
| Free trial | Not available |
| Stripe customer, invoice history, saved cards | Intact |

That table is what the unban screen and the unban email both have to carry. An unbanned customer who
returns to an unexpectedly free team with dead integrations is a support ticket one paragraph
prevents.

`unbanUser` reads the latest `ban` event's `cancelledSubscriptionCount` **before** it writes
anything, because the notice needs it to tell the truth about billing.

---

## 8. The two reasons

Ban and unban each take a required **internal reason**, an optional **external reason**, and one
**"email the user"** checkbox, checked by default.

There is deliberately no "include the reason in the email" flag. Two fields replace it, and the
guarantee is structural rather than procedural: **the notice payload has no field for the internal
reason.** It is not filtered out; it has nowhere to go. A reviewer confirms it by grepping
`internalReason` and finding nothing under `packages/saas-server/src/modules/email/outbound/templates.tsx` or the payload union in
`packages/saas-server/src/modules/scheduler/jobs.ts`.

The field labels carry the whole distinction, so they are part of the design:
"Internal reason — staff only, never sent" and "Reason to send the user — this exact text appears in
the email."

Leaving the external reason blank is a legitimate, common choice. The notice still says the account
was suspended and points at support.

**The email is always English.** This is a documented exception to the rule that customer-facing
email goes through the catalogs, with a row in every locale. The reason a staff member types is
free English text, and wrapping English staff prose in translated chrome produces a half-translated
email that staff cannot review. Pass the literal `BAN_EMAIL_LOCALE`, not `DEFAULT_LOCALE`: a fork can
change its default locale, and this copy stays English either way.

**One declaration, four doors.** `banDecisionFields` is spread by both forms, both server actions,
and both internal routes, so `sendEmail`'s default exists exactly once.
`packages/saas-server/src/modules/identity/schemas/admin-users.schema.test.ts` pins it for every door.

---

## 9. The blocklist pattern format

| Pattern typed by staff | `kind` | `value` | Matches |
| --- | --- | --- | --- |
| `spam@example.com` | `email` | `spam@example.com` | that one address |
| `*@example.com` | `domain` | `example.com` | any address at that domain |
| `*@*.example.com` | `domain-suffix` | `example.com` | that domain **and** every subdomain |

Anything else is refused: a bare domain, a partial local wildcard (`ad*@example.com`), and a lone
`*`. `domain-suffix` includes the apex, because staff mean "this company" when they type it.

Matching runs **one** D1 query. Every branch is an indexed equality lookup against
`banned_email_kind_value_unique`. The wildcard never becomes a table scan or a `LIKE` prefix search.
`MAX_EMAIL_DOMAIN_LABELS` bounds the candidate list, so a hostile address cannot decide how many
values the query binds.

There is no KV cache. Sign-up already carries `RATE_LIMITS.SIGN_UP`, so the query volume is trivial,
and a cache would need invalidating on every blocklist write.

---

## 10. Blocklist chokepoints

| Point | File | Behavior |
| --- | --- | --- |
| Password sign-up | `packages/saas-server/src/composition/identity/auth-server.ts` and the sign-up action | Checks the blocklist after CAPTCHA admission, before account creation; the native HTTP path performs the same guard |
| Google, GitHub and optional OIDC sign-up | `databaseHooks.user.create.before` in `packages/saas-server/src/composition/identity/auth-server.ts` | Refuses a blocked email before creating a new user |
| Passkey registration | `packages/saas-server/src/composition/identity/auth-server.ts` | Requires an existing verified account; there is no separate passkey-first sign-up path |
| Team invite send | `packages/saas-server/src/modules/teams/invitations/service.ts` | Write nothing, send nothing, return `INVITE_SUCCESS` unchanged |
| Team invite accept | `packages/saas-server/src/modules/teams/invitations/service.ts` | Refuse — for an entry added after the invite went out |

Existing accounts use the ban policy. Social accounts are not implicitly linked by matching email;
Better Auth disables implicit linking and requires explicit linking from an authenticated account.

The invite path must keep its non-revealing contract: every invite outcome returns one identical
success shape, so a caller cannot probe who has an account. A blocklist refusal must not break that.

The refusal copy is neutral. It never says "blocked" and never names the pattern that matched.

**Adding an entry never bans an existing account.** The create dialog shows how many accounts match
and links to the filtered users list; staff ban them one at a time. An unbounded write behind one
button click is not something staff should be able to trigger by accident.

## Native service boundaries

The [account administration contract](../../packages/saas-server/src/modules/account/administration/contracts.ts) owns the
commands and projections. Its [module guide](../../packages/saas-server/src/modules/account/administration/README.md) records
trusted access, adapters and effect ordering. [RegistrationPolicy](../../packages/saas-server/src/modules/identity/auth/contracts.ts)
keeps new-account refusal separate from suspension. Application composition supplies the current
D1 session, access, OAuth/Teams/Billing capabilities, mailer, session effects and clock; domain
policy does not obtain those globally. Native Better Auth owns browser sessions, credentials and
verification proofs; bearer projections retain their separate cache and revocation rules.
