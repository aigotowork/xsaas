/** @aiPurpose Verify native manual tab activation and semantic ownership after a controlled rerender. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { userEvent as browserUserEvent } from "vitest/browser";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientAdminDatabaseMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { AntdTabs } from "./antd-tabs";

const meta = {
  title: "Design system/Navigation/Native tab collection",
  component: NativeTabCollection,
  subcomponents: { AntdTabs },
  parameters: { adminConsole: true, docs: { description: { component: "The actual AntD compatibility adapter under the host-selected production console locale/theme environment, with existing translated Inspector view names and caller-owned selection. Native arrows move focus; Enter activates. The controlled rerender must retain a named inner tablist while the native overflow remains outside. Real Config/Inspector routing and overflow commitment are covered by their owning scenes." } } },
} satisfies Meta<typeof NativeTabCollection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NativeManualActivation: Story = {
  globals: { theme: "dark" },
  async play({ canvasElement, loaded }) {
    const t = loaded.messages.Client.Admin.Database;
    const canvas = within(canvasElement);
    const list = canvas.getByRole("tablist", { name: t.views });
    const studio = within(list).getByRole("tab", { name: t.studio });
    const dictionary = within(list).getByRole("tab", { name: t.dictionary });
    const keyboard = "__vitest_browser__" in globalThis ? browserUserEvent : userEvent;
    await keyboard.tab();
    await expect(studio).toHaveFocus();
    await keyboard.keyboard("{ArrowRight}");
    await waitFor(() => expect(dictionary).toHaveFocus());
    await expect(studio).toHaveAttribute("aria-selected", "true");
    await expect(dictionary).toHaveAttribute("aria-selected", "false");
    await keyboard.keyboard("{Enter}");
    await waitFor(() => expect(dictionary).toHaveAttribute("aria-selected", "true"));
    await expect(dictionary).toHaveFocus();
    const panel = canvas.getByRole("tabpanel", { name: (name) => name.endsWith(t.dictionary) });
    await expect(panel).toHaveTextContent(t.dictionary);
    await expect(panel).toHaveAttribute("aria-labelledby", dictionary.id);
    await expect(dictionary).toHaveAttribute("aria-controls", panel.id);
    await expect(canvas.getByRole("tablist", { name: t.views })).toBe(list);
    await expect(list).toHaveAttribute("aria-orientation", "horizontal");
    await expect(list.querySelector("button[aria-haspopup='listbox']")).toBeNull();
    await expect(list.parentElement?.parentElement).not.toHaveAttribute("role", "tablist");
  },
};

function NativeTabCollection() {
  const t = useMessages(clientAdminDatabaseMessages);
  const [activeKey, setActiveKey] = useState("studio");
  return (
    <div className="max-w-2xl">
      <AntdTabs
        tabListLabel={t.views()}
        activeKey={activeKey}
        onChange={setActiveKey}
        items={[
          { key: "studio", label: t.studio(), children: <p>{t.studio()}</p> },
          { key: "dictionary", label: t.dictionary(), children: <p>{t.dictionary()}</p> },
          { key: "scenarios", label: t.scenarios(), children: <p>{t.scenarios()}</p> },
          { key: "explore", label: t.explore(), children: <p>{t.explore()}</p> },
        ]}
      />
    </div>
  );
}
