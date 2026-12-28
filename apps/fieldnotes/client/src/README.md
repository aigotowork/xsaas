# Identity and Notes screens

[app.tsx](app.tsx) installs the product router and cookie-session gate. [identity.tsx](identity.tsx) renders signup, password sign-in, native proof redemption and sign-out. [notes.tsx](notes.tsx) owns inventory, drafts, conflict recovery and save feedback.

The [combined Host](../../host/README.md) and [standalone entry](../dev/README.md) mount this app. See [contracts](../../contracts/README.md) for transport inputs and the [Notes service](../../server/notes/README.md) for authorization and revision checks.
