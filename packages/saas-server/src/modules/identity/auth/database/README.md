# Native authentication storage checks

Native database implementation moved to [Identity Repo](../../repository/README.md).
This directory retains [adapter.test.ts](adapter.test.ts), which exercises the installed upstream adapter and atomic passkey deletion with real SQLite. [Auth application](../../../../composition/identity/auth.ts) selects the request database and native provider; [proof authority](../../../../composition/identity/proof-authority.ts) uses the same native storage configuration without full authentication callbacks.
