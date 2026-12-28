/** @aiPurpose Explore real analytics declarations, readiness and copy recipes without contacting GA. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { ThemeProvider } from "next-themes";
import { AdminConsoleProvider } from "../../_components/console/console-provider";
import { DEFAULT_LOCALE, isKnownLocale, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminAnalyticsMessages, clientAdminResourcesMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { ANALYTICS_SCENARIOS, getAnalyticsScenarioCoverage } from "@xsaas/saas-server/modules/analytics/index.ts";
import { resolveExternalResources } from "@xsaas/saas-server/modules/external-resources/index.ts";
import { AnalyticsFrame } from "../_layouts/analytics-frame";
import { serializeAnalyticsQuery } from "../presentation";
import { AnalyticsStatus } from "./analytics-status";
import { EventContracts } from "./event-contracts";
import { ScenarioAnalysis } from "./scenario-analysis";
import { ScenarioQueries } from "./scenario-queries";
import { SourceCoverage } from "./source-coverage";

const acquisition = ANALYTICS_SCENARIOS[0];
const browsing = ANALYTICS_SCENARIOS.find(({ id }) => id === "catalog_browsing") ?? acquisition;
const operations = ANALYTICS_SCENARIOS.find(({ id }) => id === "machine_operations") ?? acquisition;
const writeClipboard = fn<(value: string) => Promise<void>>().mockResolvedValue(undefined);

const meta = {
  title: "Admin/Analytics/Operational catalog",
  component: ScenarioAnalysis,
  subcomponents: { AnalyticsStatus, EventContracts, ScenarioQueries, SourceCoverage },
  args: { scenario: acquisition },
  decorators: [(Story, context) => (
    <ThemeProvider attribute="class" forcedTheme={context.globals.theme === "dark" ? "dark" : "light"}>
      <AdminConsoleProvider><AnalyticsFrame status={null} controls={null}><Story /></AnalyticsFrame></AdminConsoleProvider>
    </ThemeProvider>
  )],
  parameters: { docs: { description: { component: "Production catalog declarations and safe readiness DTOs. Clipboard writes are controlled and restored after each scene. No GA report, credentials, delivery or live provider is used; declared producer coverage does not prove deployment or received events." } } },
  beforeEach() {
    const clipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    writeClipboard.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: writeClipboard } });
    return () => {
      if (clipboard) {
        Object.defineProperty(navigator, "clipboard", clipboard);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    };
  },
} satisfies Meta<typeof ScenarioAnalysis>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AcquisitionRecipe: Story = {
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminAnalyticsMessages });
    await userEvent.click(within(canvasElement).getByRole("button", { name: t.copySteps() }));
    await expect(writeClipboard).toHaveBeenCalledOnce();
    await expect(writeClipboard).toHaveBeenCalledWith(expect.stringContaining(acquisition.explore.metrics[0]));
    await expect(within(canvasElement).getByRole("link", { name: t.inspectEvent({ event: "sign_up" }) })).toHaveAttribute("href", expect.stringContaining("q=sign_up"));
  },
};

export const PartialProducerCoverage: Story = {
  args: { scenario: browsing },
  globals: { theme: "dark" },
};

export const NativeQueryCopy: Story = {
  render: () => <ScenarioQueries scenario={acquisition} />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminAnalyticsMessages });
    const canvas = within(canvasElement);
    const recipe = acquisition.queries[0];
    await userEvent.click(canvas.getByRole("button", { name: t.copyJson() }));
    await expect(writeClipboard).toHaveBeenLastCalledWith(serializeAnalyticsQuery(recipe.request));
    await userEvent.click(canvas.getByRole("button", { name: t.copyEndpoint() }));
    await expect(writeClipboard).toHaveBeenLastCalledWith(recipe.endpoint);
    await expect(canvas.getByLabelText(t.requestBody())).toHaveTextContent(recipe.request.metrics[0].name);
    await userEvent.tab();
    await expect(canvas.getByLabelText(t.requestBody())).toHaveFocus();
  },
};

export const OperationalFallback: Story = {
  render: () => <><SourceCoverage coverage={getAnalyticsScenarioCoverage(operations)} /><ScenarioQueries scenario={operations} /></>,
};

export const EventFields: Story = {
  render: () => <EventContracts query="sign_up" />,
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const expand = canvas.getAllByRole("button", { expanded: false })[0];
    await userEvent.click(expand);
    await expect(expand).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByText("sign_up", { exact: true })).toBeVisible();
  },
};

export const NoMatchingEvents: Story = {
  render: () => <EventContracts query="not-in-native-catalog" />,
};

export const MissingConfiguration: Story = {
  render: () => <AnalyticsStatus configuration={{ enabled: true, state: "incomplete", browserEnabled: true, serverEnabled: false, missingKeys: ["GOOGLE_ANALYTICS_API_SECRET"] }} delivery={{ available: false }} resources={[]} />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminAnalyticsMessages });
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByText(t.missingConfiguration(), { exact: true }));
    await expect(canvas.getByText("GOOGLE_ANALYTICS_API_SECRET", { exact: true })).toBeVisible();
  },
};

export const DeliverySnapshot: Story = {
  globals: { theme: "dark" },
  render: () => <AnalyticsStatus configuration={{ enabled: true, state: "configured-to-attempt", browserEnabled: true, serverEnabled: true, missingKeys: [] }} delivery={{ available: true, counts: { pending: 3, retry: 2, unknown: 1, accepted: 8, skipped: 0, expired: 0 } }} resources={[]} />,
};

export const PropertyAccessMissing: Story = {
  globals: { locale: "en" },
  render: () => <PropertyAccess />,
  async play({ canvasElement, globals }) {
    await expect(globals.locale).toBe("en");
    await verifyPropertyAccess({ canvasElement, locale: "en" });
  },
};

export const PropertyAccessInvalid: Story = {
  globals: { locale: "es" },
  render: () => <PropertyAccess propertyId="G-INVALID" />,
  async play({ canvasElement, globals }) {
    await expect(globals.locale).toBe("es");
    await verifyPropertyAccess({ canvasElement, locale: "es", propertyId: "G-INVALID" });
  },
};

export const PropertyAccessIdentified: Story = {
  globals: { locale: "zh" },
  render: () => <PropertyAccess propertyId="123456789" />,
  async play({ canvasElement, globals }) {
    await expect(globals.locale).toBe("zh");
    await verifyPropertyAccess({ canvasElement, locale: "zh", propertyId: "123456789" });
  },
};

function PropertyAccess({ propertyId }: { propertyId?: string }) {
  return <AnalyticsStatus configuration={{ enabled: false, browserEnabled: false, serverEnabled: false, state: "off", missingKeys: [] }} delivery={{ available: false }} resources={analyticsResources(propertyId)} />;
}

async function verifyPropertyAccess({ canvasElement, locale, propertyId }: { canvasElement: HTMLElement; locale: Locale; propertyId?: string }) {
  let phase = "load messages";
  const diagnostic: { trigger?: HTMLElement } = {};
  if ("__vitest_browser__" in globalThis) {
    const { onTestFailed } = await import("vitest");
    onTestFailed(() => {
      // Vitest calls this after cleanup; connection flags distinguish retained DOM.
      const document = canvasElement.ownerDocument;
      const active = document.activeElement;
      const tooltip = document.querySelector('[role="tooltip"]');
      const trigger = diagnostic.trigger;
      const view = document.defaultView;
      const style = tooltip && view?.getComputedStyle(tooltip);
      console.error("Analytics property-access failure after cleanup", {
        phase,
        locale,
        viewport: { width: view?.innerWidth, height: view?.innerHeight },
        canvasConnected: canvasElement.isConnected,
        activeElement: { tag: active?.tagName, role: active?.getAttribute("role"), id: active?.id },
        triggerFocused: active === trigger,
        trigger: { connected: trigger?.isConnected, expanded: trigger?.getAttribute("aria-expanded"), controls: trigger?.getAttribute("aria-controls") },
        tooltip: {
          present: Boolean(tooltip),
          count: document.querySelectorAll('[role="tooltip"]').length,
          id: tooltip?.id,
          display: style?.display,
          visibility: style?.visibility,
          opacity: style?.opacity,
          animation: style?.animationName,
          animationPlayState: style?.animationPlayState,
          transitionDuration: style?.transitionDuration,
        },
      });
    });
  }
  const [t, resourcesT] = await Promise.all([
    getMessages({ locale, module: clientAdminAnalyticsMessages }),
    getMessages({ locale, module: clientAdminResourcesMessages }),
  ]);
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  const [resource] = analyticsResources(propertyId);
  if (!resource) {
    throw new Error("The native resolver must provide the analytics fixture resource");
  }
  const scopes = [...new Set(resource.actions.map((action) => action.scope))];
  const missingKeys = [...new Set(resource.actions.flatMap((action) => action.missingKeys))];
  const resourceName = resourcesT.kinds.analytics.name();
  const trigger = canvas.getByRole("button", { name: `${resourcesT.technicalDetails()}: ${resourceName}` });
  diagnostic.trigger = trigger;
  phase = "assert initial state and resource actions";
  await expect(canvas.getByText(t.states.off(), { exact: true })).toBeVisible();
  await expect(canvas.getByText(t.deliveryNotAvailable(), { exact: true })).toBeVisible();
  await expect(canvas.getByText(resource.target.name ?? resourcesT.unidentified(), { exact: true })).toBeVisible();
  await expect(canvas.queryByText("G-INVALID", { exact: true })).not.toBeInTheDocument();
  await expect(resource.actions.length).toBeGreaterThan(0);
  for (const action of resource.actions) {
    const link = canvas.getByRole("link", { name: resourcesT.openAction({ resource: resourceName, action: resourcesT.format(`actions.${action.id}`) }) });
    await expect(link).toHaveAttribute("href", action.href);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  for (const key of missingKeys) {
    await expect(body.queryByText(key, { exact: true })).not.toBeInTheDocument();
  }
  phase = "load native keyboard";
  const keyboard = "__vitest_browser__" in globalThis
    ? (await import("vitest/browser")).userEvent
    : userEvent;
  canvas.getByRole("link", { name: t.openConfiguration() }).focus();
  for (let index = 0; index <= resource.actions.length; index += 1) {
    phase = `Tab ${index + 1}/${resource.actions.length + 1}`;
    await keyboard.tab();
  }
  phase = "assert trigger focus";
  await expect(trigger).toHaveFocus();
  phase = "find initial tooltip";
  const popup = await body.findByRole("tooltip");
  await expect(canvasElement).not.toContainElement(popup);
  phase = "wait for initial tooltip visibility";
  await waitFor(() => expect(popup).toBeVisible());
  phase = "assert initial tooltip content";
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  for (const scope of scopes) {
    await expect(within(popup).getByText(resourcesT.format(`scopes.${scope}`), { exact: true })).toBeVisible();
  }
  for (const key of missingKeys) {
    await expect(popup).toHaveTextContent(key);
  }
  if (missingKeys.length === 0) {
    await expect(within(popup).queryByText(resourcesT.missingKeys(), { exact: false })).not.toBeInTheDocument();
  } else {
    await expect(within(popup).getByText(resourcesT.missingKeys(), { exact: false })).toBeVisible();
  }
  phase = "Escape input";
  await keyboard.keyboard("{Escape}");
  phase = "wait for tooltip close";
  await waitFor(() => expect(body.queryByRole("tooltip")).not.toBeInTheDocument());
  phase = "assert closed state and restored focus";
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).toHaveFocus();
  phase = "Enter input";
  await keyboard.keyboard("{Enter}");
  phase = "find reopened tooltip";
  const reopened = await body.findByRole("tooltip");
  phase = "wait for reopened tooltip visibility";
  await waitFor(() => expect(reopened).toBeVisible());
  phase = "assert reopened state, focus and content";
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(trigger).toHaveFocus();
  for (const scope of scopes) {
    await expect(within(reopened).getByText(resourcesT.format(`scopes.${scope}`), { exact: true })).toBeVisible();
  }
  for (const key of missingKeys) {
    await expect(reopened).toHaveTextContent(key);
  }
  phase = "play complete; native post-play phase";
}

function analyticsResources(propertyId?: string) {
  return resolveExternalResources({ input: {
    cloudflare: { metadata: { databases: [], namespaces: [], buckets: [], queues: [], images: false, email: false } },
    stripe: { mode: "test", priceKeys: [] }, google: { analyticsPropertyId: propertyId }, github: {},
  } }).filter((resource) => resource.kind === "analytics");
}
