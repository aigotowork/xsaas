# Offline deploy metrics report

Private presentation modules for [the metrics report command](../../packages/tooling/src/commands/render-metrics-report.mjs). Root `pnpm metrics:report [output.html]` selects starter; another app uses `node packages/tooling/src/application/command.mjs --app ID metrics:report [output.html]`. The shared [metricsHistoryPath](../../packages/tooling/src/utils/metrics.mjs) selects `apps/<id>/metrics/<context.projectName>-deploy-size-history.jsonl` for recording, artifact comparison and reporting. Local Git commit subjects supply chart labels. Without an output path the report is `apps/<id>/metrics/<context.projectName>-metrics-report.html`.

| File | Responsibility |
| --- | --- |
| [document.mjs](document.mjs) | HTML shell, range buttons, JSON escaping and inline asset composition |
| [metric-fields.mjs](metric-fields.mjs) | Report field selection and optional TTFB chart definitions |
| [styles.mjs](styles.mjs) | Embedded light/dark and reduced-motion styles |
| [browser.mjs](browser.mjs) | Plot support, pointer/keyboard selection, brushing, range/theme controls and summary |
| [charts.mjs](charts.mjs) | Line, deploy-delta, biggest-mover and cadence rendering source |

The browser modules contain source strings inserted into the same inline script. The output remains one HTML file that opens offline; it does not load these modules, a chart library or external assets. Command arguments, Git/history reads, filesystem writes and stdout stay in the command entrypoint.
