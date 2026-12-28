# Standalone viewer fixture

[browser.mjs](browser.mjs) operates the real viewer using the foundation's sanitized rich JSON fixture. It starts only the local Vite host when no target URL is supplied; it performs no application build, authentication or backend writes. The fixture must contain an interaction with an exact-linked native span. Complete evidence is generated in memory from the foundation's synthetic inputs using its canonical report builder; legacy and ambiguous fixtures exercise presentation only.

From the repository root, run `node tools/trace-performance/viewer/verification/browser.mjs`. An optional first argument selects an existing viewer URL, `file://` URL or exported HTML filesystem path; an optional second argument selects the sanitized report path. Checks include file import/export equality, missing evidence, filters, keyboard focus, light/dark and narrow layout, local catalogs, axe and external-request detection. No screenshots are captured.
