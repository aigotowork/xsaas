import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { Page } from "playwright";

const require = createRequire(import.meta.resolve("@storybook/addon-a11y"));
const AXE_SOURCE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

/** Scan the whole rendered document without changing its CSP or disabling rules. */
export async function scanAccessibility({ page }: { page: Pick<Page, "evaluate"> }): Promise<AccessibilityScan> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const animations = document.getAnimations().filter((animation) => {
      const endTime = animation.effect?.getComputedTiming().endTime;
      // Scroll timelines report CSSUnitValue percentages and finish only when the reader scrolls.
      return typeof endTime === "number" && Number.isFinite(endTime);
    });
    await Promise.all(animations.map((animation) => animation.finished.catch(() => {})));
  });
  // DevTools evaluation works with restrictive CSP; injecting an inline script does not.
  await page.evaluate(AXE_SOURCE);
  return page.evaluate<AccessibilityScan>(`(async () => {
    const result = await window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }
    });
    const summarize = (rule) => ({
      id: rule.id,
      help: rule.help,
      helpUrl: rule.helpUrl,
      nodes: rule.nodes.map((node) => ({
        target: node.target,
        failureSummary: node.failureSummary
      }))
    });
    return {
      passes: result.passes.length,
      violations: result.violations.map(summarize),
      incomplete: result.incomplete.map(summarize)
    };
  })()`);
}

/** Fail on actionable violations, retaining selectors and manual-review evidence. */
export async function assertAccessibility({ page, label }: { page: Page; label: string }): Promise<AccessibilityScan> {
  const result = await scanAccessibility({ page });
  if (result.incomplete.length) {
    const incomplete = result.incomplete.map((rule) => ({
      id: rule.id,
      targets: rule.nodes.flatMap((node) => node.target),
    }));
    process.stdout.write(`[a11y] ${label}: manual review required: ${JSON.stringify(incomplete)}\n`);
  }
  if (result.violations.length) {
    throw new Error(`[a11y] ${label}: ${JSON.stringify(result.violations, null, 2)}`);
  }
  return result;
}

export interface AccessibilityScan {
  passes: number;
  violations: AccessibilityRule[];
  incomplete: AccessibilityRule[];
}

interface AccessibilityRule {
  id: string;
  help: string;
  helpUrl: string;
  nodes: { target: unknown; failureSummary?: string }[];
}
