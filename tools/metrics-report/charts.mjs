export const CHART_RENDERERS = `function renderLineChart(spec, rows) {
  const series = spec.series
    .map((definition) => ({ ...definition, points: seriesPoints(rows, definition.key) }))
    .filter((definition) => definition.points.length > 0)
    .map((definition) => ({
      ...definition,
      color: SLOT_COLORS[definition.slot],
      byTime: new Map(definition.points.map((point) => [point.t, point])),
    }));

  if (series.length === 0) return null;

  const card = createCard({
    title: spec.title,
    subtitle: spec.subtitle,
    legendItems: series.map((definition) => ({ label: definition.label, color: definition.color })),
  });

  const stats = el("div", "stats");
  for (const definition of series) {
    stats.append(statTile({
      label: definition.label + " — latest",
      value: formatValue(definition.points[definition.points.length - 1].v, spec.unit),
      points: definition.points,
      unit: spec.unit,
      color: definition.color,
    }));
  }
  card.append(stats);

  const timeline = [...new Map(rows.map((row) => [row.t, row])).values()].sort((a, b) => a.t - b.t);

  if (timeline.length > 1) {
    const frame = createPlotFrame({ label: spec.title + " over time" });
    const allPoints = series.flatMap((definition) => definition.points);
    const minT = Math.min(...allPoints.map((point) => point.t));
    const maxT = Math.max(...allPoints.map((point) => point.t));
    const ticks = buildTicks(Math.max(...allPoints.map((point) => point.v)), spec.unit);
    const top = ticks[ticks.length - 1].value;
    const scaleX = (t) => MARGIN.left + (maxT === minT ? frame.innerWidth : ((t - minT) / (maxT - minT)) * frame.innerWidth);
    const scaleY = (v) => MARGIN.top + frame.innerHeight - (v / top) * frame.innerHeight;

    drawYAxis({ svg: frame.svg, ticks, scaleY, innerWidth: frame.innerWidth });
    const tickCount = Math.min(6, timeline.length);
    drawXLabels({
      svg: frame.svg,
      labels: Array.from({ length: tickCount }, (unused, index) => {
        const t = minT + ((maxT - minT) * index) / Math.max(1, tickCount - 1);
        return { x: scaleX(t), text: formatDate(t) };
      }),
    });

    const crosshair = svgEl("line", {
      x1: 0, x2: 0, y1: MARGIN.top, y2: MARGIN.top + frame.innerHeight,
      stroke: "var(--baseline)", "stroke-width": 1, opacity: 0,
    });
    frame.svg.append(crosshair);

    const markers = [];
    for (const definition of series) {
      const path = svgEl("path", {
        class: "series-line",
        d: definition.points.map((point, index) => (index === 0 ? "M" : "L") + scaleX(point.t) + " " + scaleY(point.v)).join(" "),
        fill: "none", stroke: definition.color, "stroke-width": 2,
        "stroke-linejoin": "round", "stroke-linecap": "round",
      });
      frame.svg.append(path);
      const length = path.getTotalLength ? path.getTotalLength() : 0;
      if (length > 0) {
        path.style.strokeDasharray = length;
        path.style.strokeDashoffset = length;
      }
      // One dot per recorded deploy, so every commit is a visible point on the line.
      for (const point of definition.points) {
        frame.svg.append(svgEl("circle", {
          class: "dot", cx: scaleX(point.t), cy: scaleY(point.v), r: DOT_RADIUS,
          fill: definition.color, stroke: "var(--surface-1)", "stroke-width": 2,
        }));
      }
      const last = definition.points[definition.points.length - 1];
      frame.svg.append(svgEl("circle", {
        cx: scaleX(last.t), cy: scaleY(last.v), r: MARKER_RADIUS,
        fill: definition.color, stroke: "var(--surface-1)", "stroke-width": 2,
      }));
      const endLabel = svgEl("text", { x: scaleX(last.t) + 10, y: scaleY(last.v) + 4, class: "end-label" });
      endLabel.textContent = formatValue(last.v, spec.unit);
      frame.svg.append(endLabel);
      const marker = svgEl("circle", {
        cx: 0, cy: 0, r: MARKER_RADIUS, fill: definition.color,
        stroke: "var(--surface-1)", "stroke-width": 2, opacity: 0,
      });
      frame.svg.append(marker);
      markers.push({ definition, marker });
    }

    attachSelection({
      frame,
      count: timeline.length,
      positionOf: (index) => scaleX(timeline[index].t),
      onSelect: (index) => {
        const anchor = timeline[index];
        const x = scaleX(anchor.t);
        crosshair.setAttribute("x1", x);
        crosshair.setAttribute("x2", x);
        crosshair.setAttribute("opacity", 1);
        const tooltipRows = [];
        for (const { definition, marker } of markers) {
          const point = definition.byTime.get(anchor.t);
          if (!point) {
            marker.setAttribute("opacity", 0);
            continue;
          }
          marker.setAttribute("cx", scaleX(point.t));
          marker.setAttribute("cy", scaleY(point.v));
          marker.setAttribute("opacity", 1);
          tooltipRows.push({
            color: definition.color,
            value: formatValue(point.v, spec.unit),
            label: definition.label,
          });
        }
        fillTooltip(frame.tooltip, {
          head: describeRun(anchor),
          subject: anchor.commitSubject,
          rows: tooltipRows,
        });
        placeTooltip({ wrapper: frame.wrapper, tooltip: frame.tooltip, plotX: x });
      },
      onClear: () => {
        crosshair.setAttribute("opacity", 0);
        for (const { marker } of markers) marker.setAttribute("opacity", 0);
      },
    });

    const toTime = (x) => minT + ((x - MARGIN.left) / frame.innerWidth) * (maxT - minT);
    enableBrush({ frame, resolve: (from, to) => ({ start: toTime(from), end: toTime(to) }) });

    card.append(frame.wrapper);
  }

  addTable(card, {
    columns: ["Deploy", "Commit", "Title", ...series.map((definition) => definition.label)],
    rows: [...timeline].reverse().map((row) => [
      formatDateTime(row.t),
      commitCell(row),
      titleCell(row),
      ...series.map((definition) => {
        const point = definition.byTime.get(row.t);
        return point ? formatValue(point.v, spec.unit) : "—";
      }),
    ]),
  });

  return card;
}

function buildDeltas(rows, key) {
  const points = seriesPoints(rows, key);
  return points.slice(1).map((point, index) => ({
    ...point,
    diff: point.v - points[index].v,
    previous: points[index].v,
    previousT: points[index].t,
  }));
}

function renderDeltaChart(spec, rows) {
  const deltas = buildDeltas(rows, spec.key);
  if (deltas.length === 0) return null;

  const grew = deltas.filter((entry) => entry.diff > 0).length;
  const card = createCard({
    title: spec.title,
    subtitle: spec.subtitle,
    legendItems: [
      { label: "Grew", color: "var(--grow)", shape: "rect" },
      { label: "Shrank", color: "var(--shrink)", shape: "rect" },
    ],
  });

  const net = deltas.reduce((sum, entry) => sum + entry.diff, 0);
  const stats = el("div", "stats");
  const netTile = el("div");
  netTile.append(el("div", "stat-label", "Net change over range"), el("div", "stat-value", formatSigned(net, spec.unit)));
  netTile.append(el("div", "stat-delta", grew + " of " + deltas.length + " deploys grew it"));
  stats.append(netTile);
  const biggest = deltas.reduce((a, b) => (Math.abs(b.diff) > Math.abs(a.diff) ? b : a));
  const biggestTile = el("div");
  biggestTile.append(
    el("div", "stat-label", "Largest single move"),
    el("div", "stat-value", formatSigned(biggest.diff, spec.unit)),
    el("div", "stat-delta", describeRun(biggest))
  );
  stats.append(biggestTile);
  card.append(stats);

  const frame = createPlotFrame({ label: spec.title });
  const maxAbs = Math.max(...deltas.map((entry) => Math.abs(entry.diff))) || 1;
  const ticks = buildTicks(maxAbs, spec.unit);
  const top = ticks[ticks.length - 1].value;
  const midY = MARGIN.top + frame.innerHeight / 2;
  const scaleY = (v) => midY - (v / top) * (frame.innerHeight / 2);
  const signedTicks = [
    ...ticks.slice(1).map((tick) => ({ value: -tick.value, label: "−" + tick.label })).reverse(),
    ...ticks.map((tick) => ({ value: tick.value, label: tick.value === 0 ? "0" : "+" + tick.label })),
  ];
  drawYAxis({ svg: frame.svg, ticks: signedTicks, scaleY, innerWidth: frame.innerWidth });

  const slot = frame.innerWidth / deltas.length;
  const thickness = Math.max(1, Math.min(BAR_MAX_THICKNESS, slot - BAR_GAP));
  const centerOf = (index) => MARGIN.left + slot * (index + 0.5);
  const bars = deltas.map((entry, index) => {
    const height = Math.max(1, Math.abs(scaleY(entry.diff) - midY));
    const bar = svgEl("rect", {
      class: "bar",
      x: centerOf(index) - thickness / 2,
      y: entry.diff >= 0 ? midY - height : midY,
      width: thickness,
      height,
      rx: Math.min(4, thickness / 2),
      fill: entry.diff === 0 ? "var(--baseline)" : entry.diff > 0 ? "var(--grow)" : "var(--shrink)",
    });
    bar.style.transformOrigin = entry.diff >= 0 ? "bottom" : "top";
    bar.style.animationDelay = Math.min(300, index * 6) + "ms";
    frame.svg.append(bar);
    return bar;
  });

  const labelCount = Math.min(6, deltas.length);
  drawXLabels({
    svg: frame.svg,
    labels: Array.from({ length: labelCount }, (unused, index) => {
      const position = Math.round((index * (deltas.length - 1)) / Math.max(1, labelCount - 1));
      return { x: centerOf(position), text: formatDate(deltas[position].t) };
    }),
  });

  attachSelection({
    frame,
    count: deltas.length,
    positionOf: centerOf,
    onSelect: (index) => {
      const entry = deltas[index];
      for (const bar of bars) bar.dataset.active = "false";
      bars[index].dataset.active = "true";
      fillTooltip(frame.tooltip, {
        head: describeRun(entry),
        subject: entry.commitSubject,
        rows: [
          {
            color: entry.diff === 0 ? "var(--baseline)" : entry.diff > 0 ? "var(--grow)" : "var(--shrink)",
            shape: "rect",
            value: formatSigned(entry.diff, spec.unit) + formatPercent(entry.diff, entry.previous),
            label: "vs previous deploy",
          },
          { color: "var(--text-muted)", value: formatValue(entry.v, spec.unit), label: "after this deploy" },
        ],
      });
      placeTooltip({ wrapper: frame.wrapper, tooltip: frame.tooltip, plotX: centerOf(index) });
    },
    onClear: () => {
      for (const bar of bars) bar.dataset.active = "false";
    },
  });

  const slotAt = (x) => Math.min(deltas.length - 1, Math.max(0, Math.floor((x - MARGIN.left) / slot)));
  enableBrush({
    frame,
    resolve: (from, to) => ({
      start: deltas[slotAt(from)].previousT,
      end: deltas[slotAt(to)].t,
    }),
  });

  card.append(frame.wrapper);
  addTable(card, {
    columns: ["Deploy", "Commit", "Title", "Change", "Size after"],
    rows: [...deltas].reverse().map((entry) => [
      formatDateTime(entry.t),
      commitCell(entry),
      titleCell(entry),
      formatSigned(entry.diff, spec.unit) + formatPercent(entry.diff, entry.previous),
      formatValue(entry.v, spec.unit),
    ]),
  });
  return card;
}

function renderMoversChart(spec, rows) {
  const deltas = buildDeltas(rows, spec.key)
    .filter((entry) => entry.diff !== 0)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
    .slice(0, MOVERS_LIMIT);

  if (deltas.length === 0) return null;

  const card = createCard({
    title: spec.title,
    subtitle: spec.subtitle,
    legendItems: [
      { label: "Grew", color: "var(--grow)", shape: "rect" },
      { label: "Shrank", color: "var(--shrink)", shape: "rect" },
    ],
  });

  const frame = createPlotFrame({ label: spec.title });
  const maxAbs = Math.max(...deltas.map((entry) => Math.abs(entry.diff)));
  const labelWidth = 130;
  const trackLeft = MARGIN.left + labelWidth;
  const trackWidth = PLOT_WIDTH - trackLeft - MARGIN.right;
  const slot = frame.innerHeight / deltas.length;
  const thickness = Math.max(6, Math.min(BAR_MAX_THICKNESS, slot - BAR_GAP * 3));
  const centerOf = (index) => MARGIN.top + slot * (index + 0.5);

  const bars = deltas.map((entry, index) => {
    const width = Math.max(2, (Math.abs(entry.diff) / maxAbs) * trackWidth);
    const bar = svgEl("rect", {
      class: "bar",
      x: trackLeft, y: centerOf(index) - thickness / 2, width, height: thickness,
      rx: Math.min(4, thickness / 2),
      fill: entry.diff > 0 ? "var(--grow)" : "var(--shrink)",
    });
    bar.style.transformOrigin = "left";
    bar.style.animationName = "grow-x";
    bar.style.animationDelay = index * 40 + "ms";
    frame.svg.append(bar);

    const name = svgEl("text", { x: MARGIN.left - 10, y: centerOf(index) + 4, class: "tick", "text-anchor": "start" });
    name.textContent = formatDate(entry.t) + (entry.commitSha ? " · " + entry.commitSha : "");
    frame.svg.append(name);

    const value = svgEl("text", { x: trackLeft + width + 8, y: centerOf(index) + 4, class: "end-label" });
    value.textContent = formatSigned(entry.diff, spec.unit);
    frame.svg.append(value);
    return bar;
  });

  frame.svg.append(svgEl("line", {
    x1: trackLeft, x2: trackLeft, y1: MARGIN.top, y2: MARGIN.top + frame.innerHeight,
    stroke: "var(--baseline)", "stroke-width": 1,
  }));

  const verticalSelection = (index) => centerOf(index);
  verticalSelection.axis = "y";
  attachSelection({
    frame,
    count: deltas.length,
    positionOf: verticalSelection,
    onSelect: (index) => {
      const entry = deltas[index];
      for (const bar of bars) bar.dataset.active = "false";
      bars[index].dataset.active = "true";
      fillTooltip(frame.tooltip, {
        head: describeRun(entry),
        subject: entry.commitSubject,
        rows: [
          {
            color: entry.diff > 0 ? "var(--grow)" : "var(--shrink)",
            shape: "rect",
            value: formatSigned(entry.diff, spec.unit) + formatPercent(entry.diff, entry.previous),
            label: "vs previous deploy",
          },
          { color: "var(--text-muted)", value: formatValue(entry.v, spec.unit), label: "after this deploy" },
        ],
      });
      placeTooltip({ wrapper: frame.wrapper, tooltip: frame.tooltip, plotX: trackLeft });
    },
    onClear: () => {
      for (const bar of bars) bar.dataset.active = "false";
    },
  });

  card.append(frame.wrapper);
  addTable(card, {
    columns: ["Deploy", "Commit", "Title", "Change", "Size after"],
    rows: deltas.map((entry) => [
      formatDateTime(entry.t),
      commitCell(entry),
      titleCell(entry),
      formatSigned(entry.diff, spec.unit) + formatPercent(entry.diff, entry.previous),
      formatValue(entry.v, spec.unit),
    ]),
  });
  return card;
}

function startOfWeek(ms) {
  const date = new Date(ms);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return date.getTime();
}

function renderCadenceChart(spec, rows) {
  if (rows.length === 0) return null;
  const counts = new Map();
  for (const row of rows) {
    const week = startOfWeek(row.t);
    counts.set(week, (counts.get(week) ?? 0) + 1);
  }
  const weeks = [...counts.entries()].map(([t, count]) => ({ t, v: count })).sort((a, b) => a.t - b.t);
  if (weeks.length < 2) return null;

  const card = createCard({ title: spec.title, subtitle: spec.subtitle });
  const busiest = weeks.reduce((a, b) => (b.v > a.v ? b : a));
  const stats = el("div", "stats");
  const average = rows.length / weeks.length;
  const averageTile = el("div");
  averageTile.append(
    el("div", "stat-label", "Deploys per week"),
    el("div", "stat-value", average.toFixed(1)),
    el("div", "stat-delta", rows.length + " deploys across " + weeks.length + " weeks")
  );
  const busiestTile = el("div");
  busiestTile.append(
    el("div", "stat-label", "Busiest week"),
    el("div", "stat-value", String(busiest.v)),
    el("div", "stat-delta", "week of " + formatDate(busiest.t))
  );
  stats.append(averageTile, busiestTile);
  card.append(stats);

  const frame = createPlotFrame({ label: spec.title });
  const ticks = buildTicks(Math.max(...weeks.map((week) => week.v)), "count");
  const top = ticks[ticks.length - 1].value;
  const scaleY = (v) => MARGIN.top + frame.innerHeight - (v / top) * frame.innerHeight;
  drawYAxis({ svg: frame.svg, ticks, scaleY, innerWidth: frame.innerWidth });

  const slot = frame.innerWidth / weeks.length;
  const thickness = Math.max(2, Math.min(BAR_MAX_THICKNESS, slot - BAR_GAP));
  const centerOf = (index) => MARGIN.left + slot * (index + 0.5);
  const baseline = MARGIN.top + frame.innerHeight;
  const bars = weeks.map((week, index) => {
    const height = Math.max(1, baseline - scaleY(week.v));
    const bar = svgEl("rect", {
      class: "bar", x: centerOf(index) - thickness / 2, y: scaleY(week.v),
      width: thickness, height, rx: Math.min(4, thickness / 2), fill: "var(--series-1)",
    });
    bar.style.transformOrigin = "bottom";
    bar.style.animationDelay = Math.min(300, index * 20) + "ms";
    frame.svg.append(bar);
    return bar;
  });

  const labelCount = Math.min(6, weeks.length);
  drawXLabels({
    svg: frame.svg,
    labels: Array.from({ length: labelCount }, (unused, index) => {
      const position = Math.round((index * (weeks.length - 1)) / Math.max(1, labelCount - 1));
      return { x: centerOf(position), text: formatDate(weeks[position].t) };
    }),
  });

  attachSelection({
    frame,
    count: weeks.length,
    positionOf: centerOf,
    onSelect: (index) => {
      for (const bar of bars) bar.dataset.active = "false";
      bars[index].dataset.active = "true";
      fillTooltip(frame.tooltip, {
        head: "Week of " + formatDate(weeks[index].t),
        rows: [{
          color: "var(--series-1)", shape: "rect",
          value: String(weeks[index].v), label: weeks[index].v === 1 ? "deploy" : "deploys",
        }],
      });
      placeTooltip({ wrapper: frame.wrapper, tooltip: frame.tooltip, plotX: centerOf(index) });
    },
    onClear: () => {
      for (const bar of bars) bar.dataset.active = "false";
    },
  });

  card.append(frame.wrapper);
  addTable(card, {
    columns: ["Week of", "Deploys"],
    rows: [...weeks].reverse().map((week) => [formatDate(week.t), String(week.v)]),
  });
  return card;
}

`;
