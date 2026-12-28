/** @aiPurpose Replace Google's browser transport while preserving the native collector contract. */
import { fn } from "storybook/test";
import type * as GoogleTag from "@xsaas/saas-vinext/browser/google-tag.ts";

/** @aiPurpose Observe collector commands without external scripts or cookies. @aiUsage A story explicitly chooses readiness and context callbacks. */
export const browserTagPreview = {
  isReady: fn<ReturnType<typeof GoogleTag.createBrowserTag>["isReady"]>(() => false),
  pause: fn<ReturnType<typeof GoogleTag.createBrowserTag>["pause"]>(),
  setPage: fn<ReturnType<typeof GoogleTag.createBrowserTag>["setPage"]>(),
  send: fn<ReturnType<typeof GoogleTag.createBrowserTag>["send"]>(),
  readContext: fn<ReturnType<typeof GoogleTag.createBrowserTag>["readContext"]>(),
  stop: fn<ReturnType<typeof GoogleTag.createBrowserTag>["stop"]>(),
};

/** @aiPurpose Supply the inert tag to the real collector. @aiUsage Storybook aliases only the native transport. */
export const createBrowserTag = fn<typeof GoogleTag.createBrowserTag>(() => browserTagPreview);
/** @aiPurpose Record cleanup without modifying host cookies. @aiUsage Assert calls in withdrawal stories. */
export const clearBrowserTagCookies = fn<typeof GoogleTag.clearBrowserTagCookies>();

/** @aiPurpose Restore the not-ready transport between scenes. @aiUsage Preview beforeEach runs before scene-specific readiness. */
export function resetBrowserTagPreview() {
  for (const mock of Object.values(browserTagPreview)) {
    mock.mockReset();
  }
  browserTagPreview.isReady.mockReturnValue(false);
  clearBrowserTagCookies.mockReset();
  createBrowserTag.mockReset().mockReturnValue(browserTagPreview);
}
