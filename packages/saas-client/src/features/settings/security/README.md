# Sign-in methods

Passkeys enroll through Better Auth's native client after the user signs in with a verified account. New users register and verify an email/password account, or use a configured social provider, then add a passkey here. There is no passkey-first signup: the native plugin requires a fresh authenticated session by default, and bypassing it would require a separate verified account enrollment flow.

`authClient.useListPasskeys()` reads the native passkey list and refreshes it after registration or deletion. Mutations use `addPasskey` and `deletePasskey`; deletion takes the native row `id`. The UI uses the stored name or authenticator identity without inferring a current credential from the session.

The server hooks in `packages/saas-server/src/composition/identity/auth-server.ts` enforce account status, verified email, the passkey limit and retention of an alternative sign-in method before the last passkey can be deleted. Password recovery remains available to accounts that have passkeys. Provider linking uses the shared native social buttons and the server's currently configured providers.
