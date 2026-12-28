import { DEPLOYMENT_LIMITS } from "@xsaas/tooling/build/deployment-artifact.mjs";
import { CHART_RENDERERS } from "./charts.mjs";
import { buildTtfbCharts } from "./metric-fields.mjs";

export const SCRIPT = `
const SLOT_COLORS = { 1: "var(--series-1)", 2: "var(--series-2)", 3: "var(--series-3)", 4: "var(--series-4)", 5: "var(--series-5)" };
const MARGIN = { top: 16, right: 76, bottom: 28, left: 62 };
const PLOT_WIDTH = 900;
const PLOT_HEIGHT = 260;
const BAR_MAX_THICKNESS = 24;
const BAR_GAP = 2;
const SPARK_POINTS = 12;
const MOVERS_LIMIT = 8;
// Cloudflare Workers, all plans: 64 MiB uncompressed bundle (no compressed limit since Sep 2026),
// 1s startup CPU (raised from 400ms in Oct 2025).
const WORKER_UPLOAD_LIMIT_BYTES = ${DEPLOYMENT_LIMITS.workerBytes};
const STARTUP_CPU_LIMIT_MS = 1000;
const SVG_NS = "http://www.w3.org/2000/svg";

const DOT_RADIUS = 4;
const MARKER_RADIUS = 6;
const MIN_BRUSH_PX = 8;

const history = JSON.parse(document.getElementById("metrics-data").textContent);
const chartsRoot = document.getElementById("charts");
const heroRoot = document.getElementById("hero");
const zoomReset = document.getElementById("zoom-reset");
let rangeDays = 0;
let zoom = null;

const CHARTS = [
  {
    kind: "line",
    unit: "bytes",
    title: "Worker upload size",
    subtitle: "Bytes uploaded to Cloudflare on every deploy, raw and gzipped. Only the raw size counts against the limit.",
    series: [
      { key: "totalUploadBytes", label: "Total upload", slot: 1 },
      { key: "gzipBytes", label: "Gzipped", slot: 2 },
    ],
  },
  {
    kind: "line",
    unit: "bytes",
    title: "Server maps and CDN assets",
    subtitle: "Separate populations: encoded map JSON, local per-part map gzip estimate, and CDN assets. CDN bytes do not spend the Worker code limit.",
    series: [
      { key: "sourceMapEncodedBytes", label: "Encoded server maps", slot: 1 },
      { key: "sourceMapGzipBytes", label: "Server maps gzip estimate", slot: 2 },
      { key: "assetBytes", label: "CDN assets", slot: 3 },
      { key: "startupClosureBytes", label: "Static startup closure", slot: 4 },
    ],
  },
  {
    kind: "delta",
    unit: "bytes",
    key: "totalUploadBytes",
    title: "Change per deploy",
    subtitle: "Total upload size added or removed by each deploy, against the one before it.",
  },
  {
    kind: "movers",
    unit: "bytes",
    key: "totalUploadBytes",
    title: "Biggest movers",
    subtitle: "The deploys that moved upload size the most, largest first.",
  },
  {
    kind: "cadence",
    title: "Deploy cadence",
    subtitle: "Deploys recorded per calendar week.",
  },
  {
    kind: "line",
    unit: "bytes",
    title: "Startup bundle size",
    subtitle: "Bundle measured by wrangler check startup, raw and gzipped.",
    series: [
      { key: "startupBundleBytes", label: "Bundle", slot: 1 },
      { key: "startupGzipBytes", label: "Gzipped", slot: 2 },
    ],
  },
  {
    kind: "line",
    unit: "ms",
    title: "Startup CPU time",
    subtitle: "Active CPU time in the startup profile window. Cloudflare cuts off at 1s.",
    series: [
      { key: "startupActiveMs", label: "Active", slot: 1 },
      { key: "startupGcMs", label: "Garbage collection", slot: 2 },
    ],
  },
  {
    kind: "delta",
    unit: "ms",
    key: "startupActiveMs",
    title: "Change in startup CPU",
    subtitle: "Active CPU time added or removed by each deploy, against the one before it.",
  },
];

CHARTS.push(...${JSON.stringify(buildTtfbCharts())});

function formatBytes(bytes) {
  const mib = bytes / 1024 / 1024;
  if (mib >= 10) return mib.toFixed(1) + " MiB";
  if (mib >= 1) return mib.toFixed(2) + " MiB";
  if (bytes >= 1024) return (bytes / 1024).toFixed(0) + " KiB";
  return bytes.toFixed(0) + " B";
}

function formatMs(value) {
  return (value >= 100 ? value.toFixed(0) : value.toFixed(1)) + " ms";
}

function formatValue(value, unit) {
  if (unit === "count") return String(value);
  return unit === "ms" ? formatMs(value) : formatBytes(value);
}

function formatSigned(value, unit) {
  if (value === 0) return "no change";
  return (value > 0 ? "+" : "−") + formatValue(Math.abs(value), unit);
}

function formatPercent(diff, previous) {
  if (!previous || diff === 0) return "";
  const percent = Math.abs((diff / previous) * 100);
  return percent < 0.05 ? " (<0.1%)" : " (" + (diff > 0 ? "+" : "−") + percent.toFixed(1) + "%)";
}

function formatDate(ms) {
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatDateTime(ms) {
  return new Date(ms).toLocaleString(undefined, {
    month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

function describeRun(row) {
  if (!row.commitSha) return formatDateTime(row.t);
  return formatDateTime(row.t) + " · " + row.commitSha + (row.runNumber ? " · #" + row.runNumber : "");
}

function commitCell(row) {
  if (!row.commitSha) return "—";
  return row.commitSha + (row.runNumber ? " · #" + row.runNumber : "");
}

function titleCell(row) {
  return { text: row.commitSubject || "—", className: "commit-title" };
}

/** Ticks are stepped in the display unit (MiB, ms, deploys) so labels land on round numbers. */
function buildTicks(max, unit) {
  const divisor = unit !== "bytes" ? 1 : max >= 1024 * 1024 ? 1024 * 1024 : 1024;
  const suffix = unit === "count" ? "" : unit === "ms" ? " ms" : divisor === 1024 ? " KiB" : " MiB";
  const scaledMax = max / divisor;
  const rawStep = scaledMax / 4 || 1;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const steps = unit === "count" ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  const step = steps.map((m) => m * magnitude).find((candidate) => candidate >= rawStep) || rawStep;
  const decimals = Number.isInteger(step) ? 0 : 1;
  const ticks = [];
  for (let scaled = 0; scaled < scaledMax + step; scaled += step) {
    ticks.push({ value: scaled * divisor, label: scaled === 0 ? "0" : scaled.toFixed(decimals) + suffix });
  }
  return ticks;
}

function svgEl(name, attrs) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function rowsInRange(rows) {
  if (rows.length === 0) return rows;
  let visible = rows;
  if (rangeDays !== 0) {
    const cutoff = rows[rows.length - 1].t - rangeDays * 86400000;
    const withinDays = rows.filter((row) => row.t >= cutoff);
    visible = withinDays.length >= 2 ? withinDays : rows.slice(-2);
  }
  if (zoom) {
    // A zoom window narrower than a dataset's own cadence leaves it unzoomed rather than empty.
    const withinZoom = visible.filter((row) => row.t >= zoom.start && row.t <= zoom.end);
    if (withinZoom.length > 0) visible = withinZoom;
  }
  return visible;
}

function applyZoom(window) {
  zoom = window;
  render();
}

function seriesPoints(rows, key) {
  return rows.filter((row) => typeof row[key] === "number").map((row) => ({ ...row, v: row[key] }));
}

// ---------- shared card chrome ----------

function createCard({ title, subtitle, legendItems }) {
  const card = el("section", "card");
  const head = el("div", "card-head");
  const heading = el("div");
  heading.append(el("h2", null, title), el("p", "muted", subtitle));
  head.append(heading);

  if (legendItems && legendItems.length > 1) {
    const legend = el("div", "legend");
    for (const item of legendItems) {
      const entry = el("div", "legend-item");
      const key = el("span", "legend-key");
      key.dataset.shape = item.shape || "line";
      key.style.background = item.color;
      entry.append(key, el("span", null, item.label));
      legend.append(entry);
    }
    head.append(legend);
  }

  card.append(head);
  return card;
}

function addTable(card, { columns, rows }) {
  const details = el("details");
  details.append(el("summary", null, "Table view"));
  const scroll = el("div", "table-scroll");
  const table = el("table");
  const head = el("tr");
  for (const column of columns) head.append(el("th", null, column));
  table.append(head);
  for (const row of rows) {
    const tr = el("tr");
    for (const cell of row) {
      tr.append(typeof cell === "string" ? el("td", null, cell) : el("td", cell.className, cell.text));
    }
    table.append(tr);
  }
  scroll.append(table);
  details.append(scroll);
  card.append(details);
}

function sparkline(points, color) {
  const tail = points.slice(-SPARK_POINTS);
  if (tail.length < 2) return null;
  const width = 72;
  const height = 22;
  const values = tail.map((point) => point.v);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const svg = svgEl("svg", { class: "spark", viewBox: "0 0 " + width + " " + height, "aria-hidden": "true" });
  const x = (index) => (index / (tail.length - 1)) * (width - 4) + 2;
  const y = (value) => height - 3 - ((value - min) / span) * (height - 8);
  svg.append(svgEl("path", {
    d: tail.map((point, index) => (index === 0 ? "M" : "L") + x(index) + " " + y(point.v)).join(" "),
    fill: "none", stroke: "var(--baseline)", "stroke-width": 1.5, "stroke-linecap": "round", "stroke-linejoin": "round",
  }));
  svg.append(svgEl("circle", { cx: x(tail.length - 1), cy: y(values[values.length - 1]), r: 2.5, fill: color }));
  return svg;
}

function statTile({ label, value, points, unit, color }) {
  const tile = el("div");
  tile.append(el("div", "stat-label", label), el("div", "stat-value", value));
  if (points && points.length >= 2) {
    const latest = points[points.length - 1].v;
    const previous = points[points.length - 2].v;
    const diff = latest - previous;
    const delta = el("div", "stat-delta");
    if (diff !== 0) delta.dataset.dir = diff > 0 ? "up" : "down";
    delta.textContent = diff === 0
      ? "no change vs previous deploy"
      : formatSigned(diff, unit) + formatPercent(diff, previous) + " vs previous deploy";
    tile.append(delta);
    const peak = points.reduce((a, b) => (b.v > a.v ? b : a));
    tile.append(el("div", "stat-delta", "peak " + formatValue(peak.v, unit) + " on " + formatDate(peak.t)));
    const spark = sparkline(points, color);
    if (spark) tile.append(spark);
  }
  return tile;
}

// ---------- plot frame + hover layer ----------

function createPlotFrame({ label }) {
  const wrapper = el("div", "plot");
  wrapper.tabIndex = 0;
  wrapper.setAttribute("role", "group");
  wrapper.setAttribute("aria-label", label);
  const tooltip = el("div", "tooltip");
  const svg = svgEl("svg", { viewBox: "0 0 " + PLOT_WIDTH + " " + PLOT_HEIGHT, role: "img", "aria-label": label });
  wrapper.append(svg, tooltip);
  return {
    wrapper,
    svg,
    tooltip,
    innerWidth: PLOT_WIDTH - MARGIN.left - MARGIN.right,
    innerHeight: PLOT_HEIGHT - MARGIN.top - MARGIN.bottom,
  };
}

function fillTooltip(tooltip, { head, subject, rows }) {
  tooltip.replaceChildren();
  tooltip.append(el("div", "tooltip-head", head));
  if (subject) {
    tooltip.append(el("div", "tooltip-subject", subject));
  }
  for (const row of rows) {
    const line = el("div", "tooltip-row");
    const key = el("span", "legend-key");
    key.dataset.shape = row.shape || "line";
    key.style.background = row.color;
    line.append(key, el("span", "tooltip-value", row.value), el("span", "tooltip-name", row.label));
    tooltip.append(line);
  }
  tooltip.dataset.visible = "true";
}

function placeTooltip({ wrapper, tooltip, plotX }) {
  const offsetX = (plotX / PLOT_WIDTH) * wrapper.clientWidth;
  const flip = offsetX > wrapper.clientWidth - tooltip.offsetWidth - 24;
  tooltip.style.left = Math.max(0, flip ? offsetX - tooltip.offsetWidth - 12 : offsetX + 12) + "px";
}

/** One selection model for pointer, keyboard, and touch — every plot wires into it. */
function attachSelection({ frame, count, onSelect, onClear, positionOf }) {
  let current = -1;

  function select(index) {
    if (index < 0 || index >= count) return;
    current = index;
    onSelect(index);
  }

  function clear() {
    current = -1;
    frame.tooltip.dataset.visible = "false";
    onClear();
  }

  frame.svg.addEventListener("pointermove", (event) => {
    if (frame.dragging) return;
    const bounds = frame.svg.getBoundingClientRect();
    const plotX = ((event.clientX - bounds.left) / bounds.width) * PLOT_WIDTH;
    const plotY = ((event.clientY - bounds.top) / bounds.height) * PLOT_HEIGHT;
    let nearest = 0;
    for (let index = 1; index < count; index += 1) {
      if (Math.abs(positionOf(index) - (positionOf.axis === "y" ? plotY : plotX)) <
          Math.abs(positionOf(nearest) - (positionOf.axis === "y" ? plotY : plotX))) {
        nearest = index;
      }
    }
    select(nearest);
  });
  frame.svg.addEventListener("pointerleave", clear);
  frame.wrapper.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      select(current < 0 ? 0 : Math.min(count - 1, current + 1));
      event.preventDefault();
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      select(current < 0 ? count - 1 : Math.max(0, current - 1));
      event.preventDefault();
    } else if (event.key === "Escape") {
      clear();
    }
  });
  frame.wrapper.addEventListener("blur", clear);
}

/** Drag across a time-ordered plot to zoom every chart into that window. */
function enableBrush({ frame, resolve }) {
  const band = svgEl("rect", {
    class: "brush", x: 0, y: MARGIN.top, width: 0, height: frame.innerHeight,
    fill: "var(--series-1)", opacity: 0.14, "pointer-events": "none",
  });
  frame.svg.append(band);
  frame.wrapper.dataset.brushable = "true";
  let startX = null;

  function plotX(event) {
    const bounds = frame.svg.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width) * PLOT_WIDTH;
    return Math.min(MARGIN.left + frame.innerWidth, Math.max(MARGIN.left, x));
  }

  function cancel() {
    startX = null;
    frame.dragging = false;
    band.setAttribute("width", 0);
  }

  frame.svg.addEventListener("pointerdown", (event) => {
    startX = plotX(event);
    frame.dragging = true;
    frame.tooltip.dataset.visible = "false";
    frame.svg.setPointerCapture(event.pointerId);
  });

  frame.svg.addEventListener("pointermove", (event) => {
    if (startX === null) return;
    const x = plotX(event);
    band.setAttribute("x", Math.min(startX, x));
    band.setAttribute("width", Math.abs(x - startX));
  });

  frame.svg.addEventListener("pointerup", (event) => {
    if (startX === null) return;
    const x = plotX(event);
    const from = Math.min(startX, x);
    const to = Math.max(startX, x);
    const dragged = to - from;
    cancel();
    if (dragged < MIN_BRUSH_PX) return;
    const window = resolve(from, to);
    if (window && window.end > window.start) applyZoom(window);
  });

  frame.svg.addEventListener("pointercancel", cancel);
}

function drawYAxis({ svg, ticks, scaleY, innerWidth }) {
  for (const tick of ticks) {
    const y = scaleY(tick.value);
    svg.append(svgEl("line", {
      x1: MARGIN.left, x2: MARGIN.left + innerWidth, y1: y, y2: y,
      stroke: tick.value === 0 ? "var(--baseline)" : "var(--gridline)", "stroke-width": 1,
    }));
    const label = svgEl("text", { x: MARGIN.left - 10, y: y + 4, "text-anchor": "end", class: "tick" });
    label.textContent = tick.label;
    svg.append(label);
  }
}

function drawXLabels({ svg, labels }) {
  labels.forEach((entry, index) => {
    const label = svgEl("text", {
      x: entry.x, y: PLOT_HEIGHT - 8, class: "tick",
      "text-anchor": index === 0 ? "start" : index === labels.length - 1 ? "end" : "middle",
    });
    label.textContent = entry.text;
    svg.append(label);
  });
}

// ---------- chart kinds ----------

${CHART_RENDERERS}// ---------- hero ----------

function meter({ label, value, limit, unit, note }) {
  const group = el("div", "meter-group");
  const head = el("div", "meter-head");
  head.append(el("span", null, label), el("span", null, ((value / limit) * 100).toFixed(1) + "%"));
  const track = el("div", "meter");
  const fill = el("div", "meter-fill");
  track.append(fill);
  group.append(head, track, el("div", "stat-delta", note));
  requestAnimationFrame(() => {
    fill.style.width = Math.min(100, (value / limit) * 100) + "%";
  });
  return group;
}

function renderHero() {
  heroRoot.replaceChildren();
  const deploys = rowsInRange(history);
  const latest = [...deploys].reverse().find((row) => typeof row.totalUploadBytes === "number");

  if (!latest) {
    heroRoot.append(el("p", "empty", "No deploy metrics recorded yet."));
    return;
  }

  const figure = el("div", "hero-figure");
  figure.append(
    el("div", "stat-label", "Latest Worker upload (uncompressed)"),
    el("div", "hero-value", formatBytes(latest.totalUploadBytes)),
    el("div", "stat-delta", describeRun(latest))
  );
  heroRoot.append(figure);

  heroRoot.append(meter({
    label: "Uncompressed size vs Workers limit",
    value: latest.totalUploadBytes,
    limit: WORKER_UPLOAD_LIMIT_BYTES,
    note: formatBytes(WORKER_UPLOAD_LIMIT_BYTES - latest.totalUploadBytes) + " of headroom under the 64 MiB limit",
  }));

  const latestStartup = [...deploys].reverse().find((row) => typeof row.startupActiveMs === "number");
  if (latestStartup) {
    heroRoot.append(meter({
      label: "Startup CPU vs 1s budget",
      value: latestStartup.startupActiveMs,
      limit: STARTUP_CPU_LIMIT_MS,
      note: formatMs(STARTUP_CPU_LIMIT_MS - latestStartup.startupActiveMs) + " of headroom in the startup budget",
    }));
  }
}

// ---------- wiring ----------

const RENDERERS = {
  line: renderLineChart,
  delta: renderDeltaChart,
  movers: renderMoversChart,
  cadence: renderCadenceChart,
};

function render() {
  renderHero();
  zoomReset.hidden = zoom === null;
  if (zoom) {
    zoomReset.textContent = "Reset zoom · " + formatDate(zoom.start) + " – " + formatDate(zoom.end);
  }
  const rows = rowsInRange(history);
  const cards = CHARTS.map((spec) => (rows.length === 0 ? null : RENDERERS[spec.kind](spec, rows)))
    .filter(Boolean);
  chartsRoot.replaceChildren(...cards);
}

for (const button of document.querySelectorAll(".range")) {
  button.addEventListener("click", () => {
    rangeDays = Number(button.dataset.days);
    zoom = null;
    for (const other of document.querySelectorAll(".range")) {
      other.setAttribute("aria-pressed", String(other === button));
    }
    render();
  });
}

zoomReset.addEventListener("click", () => {
  zoom = null;
  render();
});

document.getElementById("theme-toggle").addEventListener("click", () => {
  const dark = document.documentElement.dataset.theme === "dark" ||
    (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "light" : "dark";
});

render();
`;
