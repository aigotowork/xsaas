# Setup wizard browser tests

`pnpm run test:setup-ui` builds and serves the actual standalone Vite frontend. It uses a temporary private environment and controlled setup/preparation runners, never real provider commands. The host's origin, session and CSP remain active.

[wizard.test.ts](wizard.test.ts) covers three locales, desktop and mobile, light/dark, normal/reduced motion, target validation, local settings editing, nested modal focus restoration, tutorial disclosure with draft retention, localized inspection reports and preparation. Unhandled browser errors fail the scenario. The same suite proves the shared [axe helper](../../../../tools/accessibility/README.md) accepts an accessible document and rejects a deliberately unnamed button.

Host/API security and provider rules stay in [setup tests](../../../../packages/tooling/src/setup/tests/README.md). The browser suite is independent of the SaaS build, D1 and cloud credentials. Coverage and design review boundaries are described in [testing](../../../../docs/development/testing.md).
