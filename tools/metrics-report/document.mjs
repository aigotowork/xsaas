import { SCRIPT } from "./browser.mjs";
import { STYLES } from "./styles.mjs";

const RANGES = [
  { label: "30d", days: 30 },
  { label: "90d", days: 90 },
  { label: "1y", days: 365 },
  { label: "All", days: 0 },
];

export function renderDocument({ data, metricsDirectory }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Deploy metrics</title>
<style>${STYLES}</style>
</head>
<body>
<main class="viz-root">
  <header class="page-head">
    <div>
      <h1>Deploy metrics</h1>
      <p class="muted">Generated from <code>${metricsDirectory}/*.jsonl</code> · re-run <code>pnpm metrics:report</code> after a deploy.</p>
    </div>
    <button type="button" class="theme-toggle" id="theme-toggle" aria-label="Toggle dark mode">Theme</button>
  </header>
  <section class="hero" id="hero"></section>
  <div class="filters">
    <span class="filters-label">Range</span>
    <div class="range-group" role="group" aria-label="Time range">
      ${RANGES.map(
        (range, index) =>
          `<button type="button" class="range" data-days="${range.days}" aria-pressed="${index === RANGES.length - 1}">${range.label}</button>`
      ).join("\n      ")}
    </div>
    <button type="button" class="zoom-reset" id="zoom-reset" hidden>Reset zoom</button>
    <span class="filters-hint">Drag across a time chart to zoom</span>
  </div>
  <div id="charts"></div>
</main>
<script type="application/json" id="metrics-data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
<script>${SCRIPT}</script>
</body>
</html>
`;
}
