export const STYLES = `
.viz-root {
  color-scheme: light;
  --surface-1: #fcfcfb;
  --plane: #f9f9f7;
  --text-primary: #0b0b0b;
  --text-secondary: #52514e;
  --text-muted: #898781;
  --gridline: #e1e0d9;
  --baseline: #c3c2b7;
  --border: rgba(11, 11, 11, 0.1);
  --shadow: rgba(11, 11, 11, 0.06);
  --good: #006300;
  --critical: #d03b3b;
  --series-1: #2a78d6;
  --series-2: #eb6834;
  --series-3: #1a8f5f;
  --series-4: #7b5ea7;
  --series-5: #0d7c99;
  --grow: #e34948;
  --shrink: #2a78d6;
  --track: #cde2fb;
}
@media (prefers-color-scheme: dark) {
  :root:where(:not([data-theme="light"])) .viz-root {
    color-scheme: dark;
    --surface-1: #1a1a19;
    --plane: #0d0d0d;
    --text-primary: #ffffff;
    --text-secondary: #c3c2b7;
    --text-muted: #898781;
    --gridline: #2c2c2a;
    --baseline: #383835;
    --border: rgba(255, 255, 255, 0.1);
    --shadow: rgba(0, 0, 0, 0.5);
    --good: #0ca30c;
    --critical: #d03b3b;
    --series-1: #3987e5;
    --series-2: #d95926;
    --series-3: #2fae77;
    --series-4: #a184cc;
    --series-5: #35a3bf;
    --grow: #e66767;
    --shrink: #3987e5;
    --track: #184f95;
  }
}
:root[data-theme="dark"] .viz-root {
  color-scheme: dark;
  --surface-1: #1a1a19;
  --plane: #0d0d0d;
  --text-primary: #ffffff;
  --text-secondary: #c3c2b7;
  --text-muted: #898781;
  --gridline: #2c2c2a;
  --baseline: #383835;
  --border: rgba(255, 255, 255, 0.1);
  --shadow: rgba(0, 0, 0, 0.5);
  --good: #0ca30c;
  --critical: #d03b3b;
  --series-1: #3987e5;
  --series-2: #d95926;
  --series-3: #2fae77;
  --series-4: #a184cc;
  --series-5: #35a3bf;
  --grow: #e66767;
  --shrink: #3987e5;
  --track: #184f95;
}
* { box-sizing: border-box; }
html, body { margin: 0; }
body { background: #f9f9f7; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
@media (prefers-color-scheme: dark) {
  :root:where(:not([data-theme="light"])) body { background: #0d0d0d; }
}
:root[data-theme="dark"] body { background: #0d0d0d; }
.viz-root {
  background: var(--plane);
  color: var(--text-primary);
  margin: 0 auto;
  max-width: 1060px;
  padding: 40px 24px 72px;
}
.page-head { align-items: flex-start; display: flex; gap: 16px; justify-content: space-between; }
.page-head h1 { font-size: 24px; font-weight: 600; margin: 0 0 6px; }
.muted { color: var(--text-muted); font-size: 13px; margin: 0; }
code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.92em; }
.theme-toggle, .range, .zoom-reset {
  appearance: none;
  background: var(--surface-1);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  cursor: pointer;
  font: inherit;
  font-size: 13px;
  padding: 5px 12px;
}
.theme-toggle, .zoom-reset { border-radius: 6px; }
.theme-toggle:hover, .range:hover, .zoom-reset:hover { color: var(--text-primary); }
.zoom-reset { border-color: var(--baseline); color: var(--text-primary); }
.filters-hint { color: var(--text-muted); font-size: 12px; }
.hero {
  background: var(--surface-1);
  border: 1px solid var(--border);
  border-radius: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 32px 48px;
  margin-top: 24px;
  padding: 24px;
}
.hero-figure .stat-label { font-size: 13px; }
.hero-value { font-size: 48px; font-weight: 600; letter-spacing: -0.02em; line-height: 1.1; }
.meter-group { flex: 1 1 260px; min-width: 240px; }
.meter-head { color: var(--text-secondary); display: flex; font-size: 12px; justify-content: space-between; margin-bottom: 6px; }
.meter { background: var(--track); border-radius: 999px; height: 8px; overflow: hidden; width: 100%; }
.meter-fill { background: var(--series-1); border-radius: 999px; height: 100%; width: 0; }
@media (prefers-reduced-motion: no-preference) {
  .meter-fill { transition: width 700ms cubic-bezier(0.22, 1, 0.36, 1); }
}
.filters { align-items: center; display: flex; gap: 12px; margin: 28px 0 20px; }
.filters-label { color: var(--text-secondary); font-size: 13px; }
.range-group { display: flex; gap: 2px; }
.range:first-child { border-radius: 6px 0 0 6px; }
.range:last-child { border-radius: 0 6px 6px 0; }
.range[aria-pressed="true"] { border-color: var(--baseline); color: var(--text-primary); font-weight: 600; }
.card {
  background: var(--surface-1);
  border: 1px solid var(--border);
  border-radius: 12px;
  margin-bottom: 24px;
  padding: 20px 20px 12px;
}
@media (prefers-reduced-motion: no-preference) {
  .card { transition: box-shadow 200ms ease; }
}
.card:hover { box-shadow: 0 2px 12px var(--shadow); }
.card-head { align-items: flex-start; display: flex; flex-wrap: wrap; gap: 12px 24px; justify-content: space-between; }
.card h2 { font-size: 15px; font-weight: 600; margin: 0 0 4px; }
.legend { display: flex; gap: 16px; }
.legend-item { align-items: center; color: var(--text-secondary); display: flex; font-size: 12px; gap: 6px; }
.legend-key { border-radius: 1px; display: inline-block; height: 2px; width: 14px; }
.legend-key[data-shape="rect"] { border-radius: 2px; height: 10px; width: 10px; }
.stats { display: flex; flex-wrap: wrap; gap: 28px; margin: 18px 0 4px; }
.stat { align-items: flex-start; display: flex; gap: 10px; }
.stat-label { color: var(--text-muted); font-size: 12px; margin-bottom: 3px; }
.stat-value { font-size: 22px; font-weight: 600; letter-spacing: -0.01em; }
.stat-delta { color: var(--text-secondary); font-size: 12px; margin-top: 3px; }
.stat-delta[data-dir="up"] { color: var(--critical); }
.stat-delta[data-dir="down"] { color: var(--good); }
.spark { display: block; height: 22px; margin-top: 6px; width: 72px; }
.plot { margin-top: 8px; position: relative; }
.plot:focus-visible { border-radius: 8px; outline: 2px solid var(--series-1); outline-offset: 2px; }
.plot svg { display: block; height: auto; touch-action: none; width: 100%; }
.plot[data-brushable="true"] svg { cursor: col-resize; }
.tick { fill: var(--text-muted); font-size: 11px; font-variant-numeric: tabular-nums; }
.end-label { fill: var(--text-secondary); font-size: 11px; font-weight: 600; font-variant-numeric: tabular-nums; }
.bar { transform-box: fill-box; }
.bar[data-active="true"] { filter: brightness(1.18); }
@media (prefers-reduced-motion: no-preference) {
  .series-line { animation: draw 800ms cubic-bezier(0.22, 1, 0.36, 1) forwards; }
  .bar { animation: grow 500ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
  .dot { animation: fade 400ms ease 600ms backwards; }
}
@keyframes draw { to { stroke-dashoffset: 0; } }
@keyframes fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes grow { from { transform: scale(1, 0); } to { transform: scale(1, 1); } }
@keyframes grow-x { from { transform: scale(0, 1); } to { transform: scale(1, 1); } }
.tooltip {
  background: var(--surface-1);
  border: 1px solid var(--border);
  border-radius: 8px;
  box-shadow: 0 4px 16px var(--shadow);
  font-size: 12px;
  left: 0;
  opacity: 0;
  padding: 8px 10px;
  pointer-events: none;
  position: absolute;
  top: 8px;
  white-space: nowrap;
  z-index: 2;
}
@media (prefers-reduced-motion: no-preference) {
  .tooltip { transition: opacity 120ms ease, transform 120ms ease; }
}
.tooltip[data-visible="true"] { opacity: 1; }
.tooltip-head { color: var(--text-muted); margin-bottom: 4px; }
.tooltip-subject {
  color: var(--text-primary);
  margin-bottom: 6px;
  max-width: 42ch;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.commit-title { color: var(--text-secondary); max-width: 46ch; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tooltip-row { align-items: baseline; display: flex; gap: 8px; }
.tooltip-row + .tooltip-row { margin-top: 3px; }
.tooltip-value { color: var(--text-primary); font-weight: 600; font-variant-numeric: tabular-nums; }
.tooltip-name { color: var(--text-secondary); }
details { margin-top: 8px; }
summary { color: var(--text-secondary); cursor: pointer; font-size: 12px; padding: 6px 0; }
table { border-collapse: collapse; font-size: 12px; font-variant-numeric: tabular-nums; margin-top: 8px; width: 100%; }
th { color: var(--text-muted); font-weight: 500; text-align: left; }
th, td { border-bottom: 1px solid var(--gridline); padding: 5px 8px 5px 0; }
td { color: var(--text-secondary); }
.table-scroll { max-height: 320px; overflow: auto; }
.empty { color: var(--text-muted); font-size: 13px; padding: 8px 0 16px; }
`;
