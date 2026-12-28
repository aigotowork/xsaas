# Example application

Read the [application guide](README.md), [workspace target contract](../../packages/tooling/src/application/README.md) and [task recipes](../../docs/development/task-recipes.md).

This application owns published content and workspace saved articles. Read [workspace domain](server/library/README.md), [pure declarations](contracts/README.md) and [canonical registration](server/contracts.ts) before changing that business. Member authorization uses native Team visibility on every use case, including guest membership; staff authority is independently live. Never accept an actor, bypass authorization, write shared private business tables or call this app's HTTP API from its server business code.

| Change | Source of truth |
| --- | --- |
| Identity, locale or deployment input | `config/`, `package.json#xsaas`, `host/wrangler.jsonc` |
| Article facts and publication state | `content/guides/en/*.mdx`; the shared content service controls served/draft selection |
| Pure business contract | `contracts/`; keep service and request implementation outside this browser-safe layer |
| Business selection and composition | `server/contracts.ts`, `server/workspace-composition.ts`, `server/library/` and `server/repo/` |
| Browser library and public preview | `client/src/`; import generated native HTTP calls, keep original uncertain mutation input, never retry a write automatically |
| Staff administration | `admin/src/`; use actual AdminApp and live server staff operations, never a public/fake actor |
| Production/standalone mounting | The same app exports are rendered by host facades and Vite `dev/main.tsx` |
| Regression coverage | `tests/{unit,integration,e2e}`; this application owns its scenarios and the check scope follows root AGENTS |

No source, messages, identity, catalogs or implementation may fall back to Starter. The application owns its inherited migration history and Drizzle input; generate or apply increments only through `pnpm app --app example ...`. Generated files and SQL/snapshots are generator outputs, not handwritten adapters. Missing shared capabilities fail closed; authored source is not accepted runtime support.
