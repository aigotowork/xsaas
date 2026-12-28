# Browser accessibility checks

[axe.ts](axe.ts) exposes `scanAccessibility({ page })` and `assertAccessibility({ page, label })` to Node-hosted Playwright tests. It reuses the axe engine installed with Storybook, scans the entire rendered document against WCAG 2.1 A/AA, and preserves the host CSP. Violations fail with rule IDs, selectors and remedies; incomplete results are printed for manual review rather than counted as passes.

Call after the scenario's readiness assertions, including open overlays and validation errors. Keep keyboard, focus, semantics and overflow assertions in the owning journey tests. Storybook uses its native addon gate; the design workbench retains its own offline browser runner.

The readiness step waits for fonts and animations whose end time is a finite number. Scroll timelines report percentage values and require user scrolling to finish; they must not block the scan. Infinite animations also remain outside this wait. Axe rules and the scenario's timeout stay unchanged.

[axe.test.ts](axe.test.ts) exercises the actual readiness callback with bounded font/finite-animation completion and non-completing scroll/infinite timelines.

The [setup browser suite](../../apps/starter/tests/setup-ui/README.md) proves both the successful and deliberately failing axe paths. [Testing](../../docs/development/testing.md) maps commands and coverage. Automated checks do not replace assistive-technology evaluation or [design review](../../docs/development/visual-review.md).
