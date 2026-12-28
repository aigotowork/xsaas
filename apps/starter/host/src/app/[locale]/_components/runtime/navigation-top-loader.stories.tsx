/** @aiPurpose Exercise the production navigation loader's visual lifecycle without changing application routes. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { useTopLoader } from "nextjs-toploader";
import { useEffect } from "react";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientCommonMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { NavigationTopLoader } from "./navigation-top-loader";

const meta = {
  title: "Runtime/Navigation/Progress",
  component: NavigationTopLoader,
  parameters: { docs: { description: { component: "Production deferred loader and the library's public start/done controls. Preview-only controls exercise the visual lifecycle without invoking real routes or refresh. This does not prove the application's router patch or navigation admission. The running scene remains active for accessibility inspection and cleans up the library on teardown." } } },
  render: () => <LoaderControls />,
} satisfies Meta<typeof NavigationTopLoader>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Verify start/settle and retain the active indicator for inspection. @aiUsage Controls call the real library's public API; no navigation is mocked. */
export const RunningNavigation: Story = {
  async play({ canvasElement, globals }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const msg = await getMessages({ locale, module: clientCommonMessages });
    const canvas = within(canvasElement);
    const document = canvasElement.ownerDocument;
    const body = within(document.body);
    await userEvent.click(await canvas.findByRole("button", { name: "Start preview navigation" }));
    await expect(await body.findByRole("progressbar", { name: msg.navigationLoading() })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Finish preview navigation" }));
    await waitFor(() => expect(document.querySelector("#nprogress")).not.toBeInTheDocument());
    await userEvent.click(canvas.getByRole("button", { name: "Start preview navigation" }));
    await expect(await body.findByRole("progressbar", { name: msg.navigationLoading() })).toBeVisible();
  },
};

/** @aiPurpose Inspect the same running navigation feedback against dark surfaces. @aiUsage Reuses the real start/settle assertions. */
export const DarkNavigation: Story = { ...RunningNavigation, globals: { theme: "dark" } };

function LoaderControls() {
  const { start, done, remove } = useTopLoader();
  useEffect(() => () => { done(); remove(); }, [done, remove]);
  return <><NavigationTopLoader /><div className="flex flex-wrap gap-3 p-6"><Button onClick={start}>Start preview navigation</Button><Button variant="outline" onClick={() => done()}>Finish preview navigation</Button></div></>;
}
