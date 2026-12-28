/** @aiPurpose Always restore only the current test's native Storybook pause artifact. */
import { afterEach, beforeEach } from "vitest";
import { captureStoryAnimationCleanup } from "./animation-cleanup";

let cleanup: (() => void) | undefined;

beforeEach(() => {
  cleanup = captureStoryAnimationCleanup();
});

afterEach(() => {
  cleanup?.();
  cleanup = undefined;
});
