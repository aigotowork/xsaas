# Engineering tools

Build plugins, generators and maintained development tools live here. Command orchestration lives in [scripts](../scripts/README.md); execution state and historical evidence live in `.controller/`.

| Area | Responsibility | Entry |
| --- | --- | --- |
| `content/` | Compile configured Markdown/MDX sources into Worker artifacts | Vite `contentFiles` plugin; [content guide](../apps/starter/content/README.md) |
| `design-system/components/` | Generate component Agent guides and inspect the existing relocation plan | [Tool usage](design-system/components/README.md) |
| `design-system-workbench/` | Inspect real tokens, components and assets | [Workbench](design-system-workbench/README.md) |
| `inspection/` | Connect development component observations to the independent central service | [Inspection integration](inspection/README.md) |
| `accessibility/` | Whole-document axe checks for maintained browser journeys | [Browser accessibility](accessibility/README.md) |
| [lint/](lint/README.md) | Repository lint and governance implementation | [Engineering governance](../docs/engineering-governance/README.md) |
| `tsrs-tsdk/` | Editor bridge to the repository compiler | `.vscode/settings.json` |
| `check-performance/` | Observe build stages/import graphs and compiler calls on demand | [Performance diagnosis](check-performance/README.md) |
| `trace-performance/` | Audit complete native Worker/D1/KV invocation evidence against explicit scenario budgets | [Trace audit](trace-performance/README.md) |
| Root build modules | OpenAPI generation, platform metadata, startup and bundle analysis | Vite config and co-located tests |
| [deployment-artifact.mjs](../packages/tooling/src/build/deployment-artifact.mjs) | Native Wrangler upload inspection, asset manifest, static startup closure and size limits | [Artifact check command](../packages/tooling/src/operations/check-deployment-artifact.mjs), [runtime guide](../docs/runtime/worker-hot-path-and-bundle-size.md#inspect-the-deployment-artifact) and co-located fixtures |

Use existing package commands from the repository root. A tool that depends on source paths must update its watchers, tests and generated output when those paths move.
