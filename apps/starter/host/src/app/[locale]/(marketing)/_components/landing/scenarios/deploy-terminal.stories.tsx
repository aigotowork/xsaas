import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, waitFor, within } from "storybook/test";
import { DeployTerminal } from "../deploy-terminal";

const meta = {
  title: "Marketing/Landing/Deployment illustration",
  component: DeployTerminal,
  parameters: { docs: { description: { component: "A decorative deployment illustration, not a real terminal or a deployment assertion. Reduced-motion users receive the full transcript immediately; otherwise the illustration types commands before showing its final state." } } },
} satisfies Meta<typeof DeployTerminal>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ReducedMotion: Story = {
  beforeEach: reducedMotion,
  parameters: { docs: { description: { story: "LAND-TERM-01. A visitor requesting reduced motion sees the complete illustrative transcript without waiting for typing. Tests simulate the media-query preference before mount." } } },
  async play({ canvasElement }) {
    // This output belongs to the documented illustration, not the real build/deploy service.
    await expect(await within(canvasElement).findByText("GitHub Actions", { exact: true })).toBeVisible();
  },
};

export const Animated: Story = {
  beforeEach: animatedMotion,
  parameters: { docs: { description: { story: "LAND-TERM-02. With motion enabled the final illustration is initially absent, then becomes visible after typing. Wait on the actual output; do not use a fixed sleep." } } },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(canvas.queryByText("GitHub Actions", { exact: true })).not.toBeInTheDocument();
    await waitFor(() => expect(canvas.getByText("GitHub Actions", { exact: true })).toBeVisible(), { timeout: 12_000 });
  },
};

function reducedMotion() {
  return installMotionPreference(true);
}

function animatedMotion() {
  return installMotionPreference(false);
}

function installMotionPreference(matches: boolean) {
  const original = window.matchMedia;
  window.matchMedia = (query) => {
    const result = original.call(window, query);
    if (query === "(prefers-reduced-motion: reduce)") {
      Object.defineProperty(result, "matches", { configurable: true, value: matches });
    }
    return result;
  };
  return () => {
    window.matchMedia = original;
  };
}
