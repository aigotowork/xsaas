# Fieldnotes application

Read the [application guide](README.md), [workspace target contract](../../packages/tooling/src/application/README.md) and [task recipes](../../docs/development/task-recipes.md).

Fieldnotes is an independent local notes product. It owns personal Notes, the password signup/verification flow, local captured mail and the staff account list. Read [server](server/README.md), [contracts](contracts/README.md) and [canonical registration](server/contracts.ts) before changing that business. Notes use the verified cookie actor and live personal membership on every read and write; revision checks reject stale drafts. Staff authority is independent and live.

| Change | Source of truth |
| --- | --- |
| Identity, locale or deployment input | `config/`, `package.json#xsaas`, `host/wrangler.jsonc` |
| Pure business contract | `contracts/`; keep service and request implementation outside this browser-safe layer |
| Business selection and composition | `server/contracts.ts`, `server/notes/`, `server/` identity and mail modules |
| Browser notes workspace | `client/src/`; import generated native calls, never retry a write automatically |
| Staff administration | `admin/src/`; use live server staff operations, never a public/fake actor |
| Regression coverage | `tests/{unit,integration,e2e}`; this application owns its scenarios and the check scope follows root AGENTS |

No source, messages, identity, catalogs or implementation may fall back to Starter or Example. The application owns its migration history and Drizzle input; generate or apply increments only through `pnpm app --app fieldnotes ...`. Wrangler identifiers are local-only namespaces until a real `release.json` and resources exist. Generated files and SQL/snapshots are generator outputs, not handwritten adapters. Missing shared capabilities fail closed.
