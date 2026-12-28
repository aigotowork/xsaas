# Agent initialization workflow

> [Document map](../README.md) → [Initialization journey](README.md)

Use this protocol when a user gives you [START-HERE.md](../../START-HERE.md) or asks to initialize a fork. Read [AGENTS.md](../../AGENTS.md), follow its relevant routes, and preserve prior user decisions and authorization. This guide coordinates the journey; [setup](../setup.md) owns CLI behavior and the selected application's `apps/<id>/config/definitions.ts` owns input semantics.

## Route before reading

| User situation | Read now | Defer until relevant |
| --- | --- | --- |
| Wants to try the template | [Local startup](local-development.md) | Cloud provisioning and optional integrations |
| Wants a new product | [Fork versus sibling application](README.md#先区分两种产品开发方式), [preparation](preparation.md), [customization](../development/customization.md) | Provider details until capabilities are selected |
| Wants cloud initialization | [Production preparation](production.md), [setup](../setup.md) | Domain internals unless changing behavior |
| Needs to change a capability | Its entry in [the map](../README.md) | Unrelated modules and historical verification |
| Resumes interrupted setup | [Recovery](../setup.md#results-and-recovery), the project's existing task record | Repeating already confirmed discovery and successful actions |

## Work in small decision batches

1. Establish the desired milestone and explicit application ID. Distinguish a fork customizing starter from a sibling app. Inspect `apps/<id>/package.json#xsaas`, selected configuration presence and git state. Do not dump `.env`, provider files or environment values.
2. Summarize known facts and ask only for missing decisions relevant to this stage. Give a recommended option with its effect. Preserve “undecided” rather than treating it as approval.
3. Complete local startup or the selected preparation work. Before resource mutations, make the concrete account/domain/repository and intended effects reviewable; follow the existing setup confirmation and any invoked deployment skill.
4. Execute through `pnpm app --app <id> <command>` or the wizard started with that same selection. Root convenience scripts explicitly select starter; `--project` changes resource identity inside the selected app. Private inputs belong to `apps/<id>/host/.env`. Do not duplicate provisioning, edit generated outputs, seed production test users or infer administrator identity from reply-to email.
5. Interpret exit codes and observed results. `0` can also mean cancellation before writes; `2` is incomplete preparation; `1` is invalid input or failure. Neither a zero exit nor a listening port proves a deployed user journey.
6. Record progress without secrets: confirmed identity, selected capabilities, actual completed effects, prerequisites, verification scope and next action. Reinspect after interruption; do not assume rollback or retry an uncertain destructive operation.
7. Finish the selected milestone and explicitly identify whether cloud preparation, deployment or live business verification is still outstanding. Publishing requires the applicable authorization; a setup request alone does not authorize pushing code.

## Shared surfaces

```mermaid
flowchart LR
    Human[User] --> Wizard[Local initialization wizard]
    Agent[AI] --> CLI[Existing setup CLI]
    Wizard --> CLI
    CLI --> Definitions[Shared configuration definitions]
    CLI --> Providers[Existing provider modules]
    Providers --> Report[Configuration report and next actions]
    Report --> Human
    Report --> Agent
```

The wizard is a local operator tool, independent of application authentication and deployment. Its result is evidence about the operation it ran. Follow [the production guide](production.md) for deployed behavior and the owning module for feature changes. Never request secrets in chat; use the ignored environment file or supported hidden inputs.

## Shared contract changes and release preparation

For an app-only operation, change its pure declarations and native binding, and register it once in that app's `server/contracts.ts`. For a shared SaaS change, identify every app selecting that domain and follow [the contract migration guide](../development/contract-driven-migration.md). Preserve public operation IDs, scopes, authorization, output/error semantics and stored-data compatibility; treat an intentional incompatible change as an explicit consumer migration.

The execution owner generates each affected app with `pnpm app --app <id> generate`, reviews the selected Actions/browser HTTP/OpenAPI/SDK/CLI projections and updates real callers. Shared declarations do not authorize adding the domain to an app that did not select it. Use selected `i18n:check`, generator `--check` entrypoints and the affected checks/scenarios under the [check ownership rules](../../AGENTS.md#check-scope-and-ownership).

Prepare a separate release plan for every app being delivered, following [production preparation](production.md#独立应用发布计划). The native entry is `node packages/tooling/src/application/run.mjs --app <id> -- node packages/tooling/src/operations/release-command.mjs plan`; `--ready` rejects known local blockers. The plain plan may exit successfully while listing problems: inspect `problems`, selected origin/resources, application-owned migration history and the actual source commit. Missing `release.json`, local resource placeholders or unprepared namespaced CI inputs require preparation. Setup synchronization does not establish release readiness.

Each app publishes its own fixed production candidate through the existing workflow. A base-package source change, generated SDK version or another app's successful deployment does not update that app's running Worker. Report local source/check evidence, release-plan readiness, publication receipts and live business verification separately; do not claim external services or production deployment from local acceptance.
