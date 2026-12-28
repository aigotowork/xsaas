/** @aiPurpose Exercise safe diagnostics, feature intent and explicit override feedback with controlled Actions. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { getRouter } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, userEvent, waitFor, within } from "storybook/test";
import { ThemeProvider } from "next-themes";
import { updateFeatureOverrideAction } from "@xsaas/app/generated/browser/administration.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminConfigMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { AdminConsoleProvider } from "../../_components/console/console-provider";
import { ConfigDiagnostics } from "./config-diagnostics";
import { ConfigWorkspace } from "./config-workspace";
import { FeatureOverrideForm } from "./feature-override-form";
import { FeatureSwitches } from "./feature-switches";
import { configDiagnosticsFixture, featureHistoryFixture, runtimeFeaturesFixture } from "./config.fixture.ts";

const meta = {
  title: "Admin/Configuration/Operational decisions",
  component: ConfigWorkspace,
  subcomponents: { ConfigDiagnostics, FeatureSwitches, FeatureOverrideForm },
  args: { section: "integrations", diagnostics: configDiagnosticsFixture, features: runtimeFeaturesFixture, history: featureHistoryFixture, resources: [] },
  decorators: [(Story, context) => (
    <ThemeProvider attribute="class" forcedTheme={context.globals.theme === "dark" ? "dark" : "light"}>
      <AdminConsoleProvider><Story /></AdminConsoleProvider>
    </ThemeProvider>
  )],
  beforeEach() {
    mocked(updateFeatureOverrideAction).mockReset().mockImplementation(async (input) => ({ data: { key: input.key, overrideValue: input.value, revision: input.expectedRevision + 1, updatedAt: "2026-04-10T12:00:00.000Z", updatedByUserId: "staff-fixture" } }));
    getRouter().refresh.mockClear();
    getRouter().push.mockClear();
  },
  parameters: { docs: { description: { component: "Real configuration components consume the safe projection from the native pure resolver. Override Actions are host substitutes, so saves exercise client validation, feedback and refresh only; no persisted revision, provider readiness or authorization is established." } } },
} satisfies Meta<typeof ConfigWorkspace>;

export default meta;
type Story = StoryObj<typeof meta>;

export const IntegrationDiagnostics: Story = {
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminConfigMessages });
    const disclosure = within(canvasElement).getAllByRole("button", { name: t.deploymentDetails() })[0];
    await userEvent.click(disclosure);
    await expect(disclosure).toHaveAttribute("aria-expanded", "true");
    await expect(within(canvasElement).getByRole("heading", { name: "GOOGLE_ANALYTICS_PROPERTY_ID", level: 4 })).toBeVisible();
  },
};

export const FeatureIntentAndHistory: Story = {
  globals: { theme: "dark" },
  render: () => <FeatureSwitches features={runtimeFeaturesFixture} history={featureHistoryFixture} />,
};

export const EmptyHistory: Story = {
  render: () => <FeatureSwitches features={runtimeFeaturesFixture} history={[]} />,
};

export const UnavailableSwitches: Story = {
  args: { section: "switches", features: null },
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminConfigMessages });
    const canvas = within(canvasElement);
    await expect(canvas.getByText(t.switches.unavailable(), { exact: true })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: t.switches.refresh() }));
    await expect(getRouter().refresh).toHaveBeenCalledOnce();
    await expect(updateFeatureOverrideAction).not.toHaveBeenCalled();
    if (globals.viewport?.value === "mobile") {
      // rc-tabs reads legacy keyboard codes supplied by trusted browser input.
      const keyboard = "__vitest_browser__" in globalThis
        ? (await import("vitest/browser")).userEvent
        : userEvent;
      const body = within(canvasElement.ownerDocument.body);
      const tablist = canvas.getByRole("tablist", { name: t.sections.label() });
      const overflow = await canvas.findByRole("button", { name: t.sections.label() });
      await expect(tablist).not.toContainElement(overflow);
      await expect(overflow).toHaveAttribute("aria-haspopup", "listbox");
      await expect(overflow).toHaveAttribute("aria-expanded", "false");
      await expect(body.queryByRole("listbox", { name: t.sections.label() })).not.toBeInTheDocument();
      canvas.getByRole("tab", { name: t.sections.switches() }).focus();
      await keyboard.tab();
      await expect(overflow).toHaveFocus();
      await keyboard.keyboard("{Enter}");
      await waitFor(() => expect(body.getByRole("listbox", { name: t.sections.label() })).toBeVisible());
      await expect(overflow).toHaveAttribute("aria-expanded", "true");
      await keyboard.keyboard("{Escape}");
      await waitFor(() => expect(body.queryByRole("listbox", { name: t.sections.label() })).not.toBeInTheDocument());
      await expect(overflow).toHaveFocus();
      await keyboard.keyboard("{Enter}");
      const popup = await body.findByRole("listbox", { name: t.sections.label() });
      await waitFor(() => expect(popup).toBeVisible());
      const setup = within(popup).getByRole("option", { name: t.sections.setup() });
      const optionCount = within(popup).getAllByRole("option").length;
      for (let index = 0; index < optionCount; index += 1) {
        await keyboard.keyboard("{ArrowDown}");
        if (popup.getAttribute("aria-activedescendant") === setup.id) {
          break;
        }
      }
      await expect(popup).toHaveAttribute("aria-activedescendant", setup.id);
      await expect(setup).toHaveAttribute("aria-selected", "true");
      await expect(overflow).toHaveFocus();
      await keyboard.keyboard("{Enter}");
      await expect(getRouter().push).toHaveBeenCalledOnce();
      await expect(getRouter().push).toHaveBeenCalledWith("/admin/config?section=setup");
      await expect(canvas.getByRole("tab", { name: t.sections.switches() })).toHaveAttribute("aria-selected", "true");
      await keyboard.keyboard("{Escape}");
      await waitFor(() => expect(body.queryByRole("listbox", { name: t.sections.label() })).not.toBeInTheDocument());
      await expect(overflow).toHaveFocus();
      await keyboard.keyboard("{Enter}");
      await waitFor(() => expect(body.getByRole("listbox", { name: t.sections.label() })).toBeVisible());
    }
  },
};

export const RequiredReason: Story = {
  render: () => <FeatureOverrideForm feature={runtimeFeaturesFixture.apiKeys} />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminConfigMessages });
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: t.switches.save() }));
    await expect(canvas.getByRole("textbox")).toHaveAttribute("aria-invalid", "true");
    await expect(updateFeatureOverrideAction).not.toHaveBeenCalled();
  },
};

export const SaveOverride: Story = {
  render: () => <FeatureOverrideForm feature={runtimeFeaturesFixture.apiKeys} />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminConfigMessages });
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("radio", { name: t.switches.inherit() }));
    await userEvent.type(canvas.getByRole("textbox"), "Restore deployment policy after review.");
    const save = canvas.getByRole("button", { name: t.switches.save() });
    await userEvent.click(save);
    await expect(await canvas.findByRole("status")).toHaveTextContent(t.switches.saved());
    await expect(updateFeatureOverrideAction).toHaveBeenCalledWith({ key: "apiKeys", value: null, expectedRevision: runtimeFeaturesFixture.apiKeys.revision, reason: "Restore deployment policy after review." });
    await waitFor(async () => {
      await expect(save).toHaveAccessibleName(t.switches.save());
      await expect(save).toBeDisabled();
    });
    await expect(getRouter().refresh).toHaveBeenCalledOnce();
  },
};

export const RevisionConflict: Story = {
  beforeEach() {
    mocked(updateFeatureOverrideAction).mockResolvedValue({ serverError: { code: "CONFLICT", message: "fixture_revision_conflict" } });
  },
  render: () => <FeatureOverrideForm feature={runtimeFeaturesFixture.apiKeys} />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminConfigMessages });
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByRole("textbox"), "Retain the current pause pending review.");
    const save = canvas.getByRole("button", { name: t.switches.save() });
    await userEvent.click(save);
    await expect(await canvas.findByRole("status")).toHaveTextContent("fixture_revision_conflict");
    await waitFor(async () => {
      await expect(save).toHaveAccessibleName(t.switches.save());
      await expect(save).toBeDisabled();
    });
    await userEvent.click(canvas.getByRole("button", { name: t.switches.refresh() }));
    await waitFor(async () => {
      await expect(save).toHaveAccessibleName(t.switches.save());
      await expect(save).toBeEnabled();
    });
  },
};
