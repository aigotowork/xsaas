# Fieldnotes

Fieldnotes is an independent local SaaS app for personal Notes. Starter and Lumen keep their own identities, resources, and database history. Use the upstream application launcher with the explicit ID `fieldnotes`:

```sh
pnpm app --app fieldnotes generate
pnpm app --app fieldnotes dev
pnpm app --app fieldnotes dev:client
pnpm app --app fieldnotes dev:admin
```

The Host uses port 4420, the independent Client 4421, and Admin 4422. The Host combines the same Client and Admin entries for local production preview. Set a private local `AUTH_SECRET` in the Host's ignored `.env`; no production release declaration or Cloudflare account is configured. Wrangler's identifiers in [host/wrangler.jsonc](host/wrangler.jsonc) are deterministic **local namespaces only**, with remote bindings off. Dev state is under this app's `.cache/cloudflare`; integration and browser runners create their own isolated state.

The signup form uses native password registration. The native Email service persists the verification message in Fieldnotes D1/R2 and captures its link in the local Worker log. No external addresses are sent. Open the captured link, redeem the real proof, then sign in or enter the personal workspace with the returned cookie. Notes use the verified cookie actor and live personal membership for each read and write. Revision checks prevent stale drafts from overwriting newer notes; the editor can load the current revision. Staff can read the account list; a demoted account loses access on its next request. Shared workspaces, machine APIs, external identity providers and external mail delivery are unselected.

| Entry | Responsibility |
| --- | --- |
| [Host](host/README.md), [Client](client/README.md), [Admin](admin/README.md) | Combined documents, independent surfaces and their shared mounts |
| [Config](config/README.md), [messages](messages/README.md), [artwork](public/README.md) | Fieldnotes settings, en/es copy and static assets |
| [Contracts](contracts/README.md), [server](server/README.md) | Browser operation selection, identity, local mail, Notes and staff |
| [Database](db/README.md) | Isolated Fieldnotes D1, original history and selected runtime relations |
| [Clients](clients/README.md) | Generated SDK/CLI artifacts for the two empty machine surfaces |
| [Tests](tests/README.md) | Staff fixtures and native unit, D1 and browser journeys |

The [app manifest](package.json) declares the target, ports and migrations; [tsconfig.json](tsconfig.json) selects compiler inputs. The [application launcher](../../packages/tooling/src/application/README.md) owns selection and generation.
