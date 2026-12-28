/** @aiPurpose Share actual Storybook viewport dimensions between native preview options and browser projects. */

/** @aiPurpose Own the existing desktop and narrow Chromium preview sizes. @aiUsage Browser instances and native viewport options derive from this scale. */
export const storybookViewports = {
  desktop: { width: 1440, height: 1000 },
  mobile: { width: 390, height: 844 },
};

/** @aiPurpose Supply native Storybook viewport selections without overriding its resize lifecycle. @aiUsage Project-provided initial globals select the matching option before stories run. */
export const storybookViewportOptions = Object.fromEntries(
  Object.entries(storybookViewports).map(([name, { width, height }]) => [name, {
    name,
    styles: { width: `${width}px`, height: `${height}px` },
  }]),
);
