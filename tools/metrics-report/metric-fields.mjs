// Routes measured by `scripts/measure-ttfb.mjs`, in the order they read on the chart.
const TTFB_ROUTES = [
  { key: "rootRedirect", label: "Locale redirect" },
  { key: "home", label: "Home" },
  { key: "docsRoot", label: "Docs root" },
  { key: "docsEntry", label: "Docs entry" },
  { key: "blogEntry", label: "Blog entry" },
];

export function ttfbKey({ route, phase }) {
  return `ttfb${route[0].toUpperCase()}${route.slice(1)}${phase}Ms`;
}

/** Optional charts: the renderer drops a series the history has no rows for, and a card with none. */
export function buildTtfbCharts() {
  return [
    {
      kind: "line",
      unit: "ms",
      title: "TTFB by route (warm median)",
      subtitle: "Median time to first byte over the warm requests that follow the cold one.",
      series: TTFB_ROUTES.map((route, index) => ({
        key: ttfbKey({ route: route.key, phase: "Warm" }),
        label: route.label,
        slot: index + 1,
      })),
    },
    {
      kind: "line",
      unit: "ms",
      title: "TTFB cold vs warm",
      subtitle:
        "First request after a deploy against the warm median, on the default-locale home.",
      series: [
        {
          key: ttfbKey({ route: "home", phase: "Cold" }),
          label: "Cold (first request)",
          slot: 1,
        },
        { key: ttfbKey({ route: "home", phase: "Warm" }), label: "Warm median", slot: 2 },
      ],
    },
  ];
}

export const METRIC_FIELDS = [
  "totalUploadBytes",
  "gzipBytes",
  "sourceMapEncodedBytes",
  "sourceMapGzipBytes",
  "assetBytes",
  "startupClosureBytes",
  "startupBundleBytes",
  "startupGzipBytes",
  "startupActiveMs",
  "startupGcMs",
  "startupIdleMs",
  "startupSampledMs",
  ...TTFB_ROUTES.flatMap((route) => [
    ttfbKey({ route: route.key, phase: "Cold" }),
    ttfbKey({ route: route.key, phase: "Warm" }),
  ]),
];
