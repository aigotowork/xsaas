/** @aiPurpose Recover native portable-story animation cleanup when its accessibility hook rejects. */
import { pauseAnimations } from "storybook/preview-api";

let nativePauseStyle: string | undefined;

/** @aiUsage Capture before each native story; invoke the returned cleanup even when the story rejects. */
export function captureStoryAnimationCleanup() {
  const signature = getNativePauseStyle();
  const previousStyles = new Set(document.head.querySelectorAll("style"));
  return () => {
    for (const style of document.head.querySelectorAll("style")) {
      if (!previousStyles.has(style) && style.textContent === signature) {
        style.remove();
      }
    }
  };
}

function getNativePauseStyle() {
  if (nativePauseStyle !== undefined) {
    return nativePauseStyle;
  }
  const previousStyles = new Set(document.head.querySelectorAll("style"));
  const cleanup = pauseAnimations();
  try {
    const addedStyles = [...document.head.querySelectorAll("style")].filter((style) => !previousStyles.has(style));
    if (addedStyles.length !== 1 || !addedStyles[0]?.textContent) {
      throw new Error("Storybook pauseAnimations no longer creates one identifiable style; review host cleanup");
    }
    nativePauseStyle = addedStyles[0].textContent;
    return nativePauseStyle;
  } finally {
    cleanup();
  }
}
