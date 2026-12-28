/** @aiPurpose Exercise production dictionary, query forms, results and inspector tabs with controlled HTTP. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import type { OnUrlUpdateFunction } from "nuqs/adapters/testing";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminDatabaseMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { DatabaseDictionary } from "./database-dictionary";
import { DatabaseInspector } from "./database-inspector";
import { DatabaseScenarioResults } from "./database-scenario-results";
import { DatabaseScenarios } from "./database-scenarios";
import { databaseFetchFixture, databaseQueryFixture, databaseResultFixture, databaseScenarioFixture, databaseSchemaFixture, installDatabaseTransport } from "./database.fixture.ts";
import { withDatabaseConsole } from "./database.preview.tsx";

const inspectorUrlUpdate = fn<OnUrlUpdateFunction>();

const meta = {
  title: "Admin/Database/Inspection tools",
  component: DatabaseDictionary,
  subcomponents: { DatabaseInspector, DatabaseScenarios, DatabaseScenarioResults },
  args: { tables: databaseSchemaFixture.entities },
  decorators: [withDatabaseConsole],
  beforeEach: () => installDatabaseTransport(),
  parameters: { docs: { description: { component: "Synthetic, typed membership projections exercise real production components. HTTP only returns in-memory fixtures. Graph metadata intentionally omits user/inviter roles and remains partial. Studio uses the host's unavailable BFF substitute; the inspector story proves shell/tab behavior, not working SQL or Studio persistence." } } },
} satisfies Meta<typeof DatabaseDictionary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SearchDictionary: Story = {
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByRole("searchbox"), "isActive");
    await expect(await canvas.findByText("team_membership", { exact: true })).toBeVisible();
    await expect(canvas.queryByText("team", { exact: true })).not.toBeInTheDocument();
    await userEvent.clear(canvas.getByRole("searchbox"));
    await expect(await canvas.findByText("team", { exact: true })).toBeVisible();
  },
};

export const EmptyDictionary: Story = { args: { tables: [] } };

export const RunScenario: Story = {
  render: () => <DatabaseScenarios scenarios={[databaseScenarioFixture]} />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminDatabaseMessages });
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: t.run() }));
    await expect(await canvas.findByRole("table", { name: t.resultTable() })).toHaveTextContent("membership-active");
    await expect(databaseFetchFixture).toHaveBeenCalledOnce();
  },
};

export const InvalidScenarioParameter: Story = {
  render: () => <DatabaseScenarios scenarios={[databaseScenarioFixture]} />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminDatabaseMessages });
    const canvas = within(canvasElement);
    const parameter = canvas.getByRole("textbox", { name: databaseScenarioFixture.parameters[0].label });
    await userEvent.clear(parameter);
    await userEvent.click(canvas.getByRole("button", { name: t.run() }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(t.invalidParameters());
    // The separate Alert can appear before AntD's associated field help finishes entering.
    await waitFor(async () => {
      await expect(parameter).toHaveAttribute("aria-invalid", "true");
      await expect(parameter).toHaveAccessibleDescription();
      const help = (parameter.getAttribute("aria-describedby") ?? "").split(/\s+/)
        .map((id) => parameter.ownerDocument.getElementById(id))
        .find((element) => element?.textContent?.includes(t.invalidParameters()));
      if (!help) {
        throw new Error("Expected the invalid field to describe its native validation help");
      }
      const error = within(help).getByText(t.invalidParameters(), { exact: true });
      await expect(error).toBeVisible();
      for (let node: HTMLElement | null = error; node && canvasElement.contains(node); node = node.parentElement) {
        await expect(getComputedStyle(node).opacity).toBe("1");
      }
    });
    await expect(databaseFetchFixture).not.toHaveBeenCalled();
  },
};

export const QueryUnavailable: Story = {
  beforeEach: () => installDatabaseTransport({ fail: true }),
  render: () => <DatabaseScenarios scenarios={[databaseScenarioFixture]} />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminDatabaseMessages });
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: t.run() }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(t.queryFailed());
    await expect(canvas.getByRole("button", { name: t.run() })).toBeEnabled();
  },
};

export const NoScenarios: Story = { render: () => <DatabaseScenarios scenarios={[]} /> };

export const TruncatedResults: Story = {
  globals: { theme: "dark" },
  render: () => <DatabaseScenarioResults scenario={databaseScenarioFixture} result={{ ...databaseResultFixture, truncated: true }} parameters={{ teamId: "team-fixture" }} />,
};

export const EmptyResults: Story = {
  render: () => <DatabaseScenarioResults scenario={databaseScenarioFixture} result={{ ...databaseResultFixture, rows: [] }} parameters={{ teamId: "team-fixture" }} />,
};

export const InspectorTabs: Story = {
  parameters: { onUrlUpdate: inspectorUrlUpdate },
  beforeEach() {
    inspectorUrlUpdate.mockClear();
  },
  render: () => <DatabaseInspector title={databaseScenarioFixture.title} description={databaseScenarioFixture.description} breadcrumbs={[]} context={null} dictionary={databaseSchemaFixture.entities} scenarios={[databaseScenarioFixture]} schemaGraph={databaseSchemaFixture} scenarioGraphs={{ [databaseScenarioFixture.id]: databaseQueryFixture }} />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminDatabaseMessages });
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("tab", { name: t.dictionary() })).toHaveAttribute("aria-selected", "true");
    if (globals.viewport?.value === "mobile") {
      // rc-tabs reads legacy keyboard codes supplied by trusted browser input.
      const keyboard = "__vitest_browser__" in globalThis
        ? (await import("vitest/browser")).userEvent
        : userEvent;
      const body = within(canvasElement.ownerDocument.body);
      const tablist = canvas.getByRole("tablist", { name: t.views() });
      const overflow = await canvas.findByRole("button", { name: t.views() });
      await expect(tablist).not.toContainElement(overflow);
      await expect(overflow).toHaveAttribute("aria-haspopup", "listbox");
      await expect(overflow).toHaveAttribute("aria-expanded", "false");
      await expect(body.queryByRole("listbox", { name: t.views() })).not.toBeInTheDocument();
      canvas.getByRole("tab", { name: t.dictionary() }).focus();
      await keyboard.tab();
      await expect(overflow).toHaveFocus();
      await keyboard.keyboard("{Enter}");
      await waitFor(() => expect(body.getByRole("listbox", { name: t.views() })).toBeVisible());
      await expect(overflow).toHaveAttribute("aria-expanded", "true");
      await keyboard.keyboard("{Escape}");
      await waitFor(() => expect(body.queryByRole("listbox", { name: t.views() })).not.toBeInTheDocument());
      await expect(overflow).toHaveFocus();
      await keyboard.keyboard("{Enter}");
      const popup = await body.findByRole("listbox", { name: t.views() });
      await waitFor(() => expect(popup).toBeVisible());
      const scenarios = within(popup).getByRole("option", { name: t.scenarios() });
      const optionCount = within(popup).getAllByRole("option").length;
      for (let index = 0; index < optionCount; index += 1) {
        await keyboard.keyboard("{ArrowDown}");
        if (popup.getAttribute("aria-activedescendant") === scenarios.id) {
          break;
        }
      }
      await expect(popup).toHaveAttribute("aria-activedescendant", scenarios.id);
      await expect(scenarios).toHaveAttribute("aria-selected", "true");
      await expect(overflow).toHaveFocus();
      await keyboard.keyboard("{Enter}");
      await waitFor(() => expect(canvas.getByRole("tab", { name: t.scenarios() })).toHaveAttribute("aria-selected", "true"));
      await waitFor(() => expect(inspectorUrlUpdate.mock.lastCall?.[0].searchParams.get("inspector")).toBe("scenarios"));
      await expect(inspectorUrlUpdate).toHaveBeenCalledOnce();
      await keyboard.keyboard("{Escape}");
      await waitFor(() => expect(body.queryByRole("listbox", { name: t.views() })).not.toBeInTheDocument());
      await expect(overflow).toHaveFocus();
      await keyboard.keyboard("{Enter}");
      await waitFor(() => expect(body.getByRole("listbox", { name: t.views() })).toBeVisible());
    } else {
      await userEvent.click(canvas.getByRole("tab", { name: t.scenarios() }));
    }
    await expect(canvas.getByRole("tab", { name: t.scenarios() })).toHaveAttribute("aria-selected", "true");
    await expect(canvas.getByRole("button", { name: t.run() })).toBeVisible();
    await expect(databaseFetchFixture).not.toHaveBeenCalled();
  },
};
