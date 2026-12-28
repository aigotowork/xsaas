/** @aiPurpose Exercise the controlled native expiry field, including its no-expiry schema sentinel. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useForm } from "react-hook-form";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { API_KEY_EXPIRY_DAY_OPTIONS } from "@xsaas/app/config/constants.ts";
import { Form, FormField, FormItem, FormLabel } from "@xsaas/ui/components/forms/form.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientSettingsApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { ApiKeyExpirySelect } from "@xsaas/saas-client/features/api-access/api-keys/creation/api-key-expiry-select.tsx";

const meta = {
  title: "Workspace/API access/Credential expiry",
  component: ExpiryField,
  subcomponents: { ApiKeyExpirySelect },
  parameters: { docs: { description: { component: "Real controlled expiry field inside its required Form context. Days and never-expiring selection update local form state; service-side parent lifetime enforcement is outside this story." } } },
} satisfies Meta<typeof ExpiryField>;
export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Select a bounded lifetime then return to explicit no-expiry. @aiUsage Verifies closure/focus between selections and leaves the named listbox open for accessibility scanning. */
export const LifetimeSelection: Story = {
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientSettingsApiKeysMessages });
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const trigger = canvas.getByRole("combobox", { name: t.expiryLabel() });
    await userEvent.click(trigger);
    const firstList = await body.findByRole("listbox", { name: t.expiryLabel() });
    await waitFor(() => expect(firstList).toBeVisible());
    const days = API_KEY_EXPIRY_DAY_OPTIONS[0];
    await userEvent.click(within(firstList).getByRole("option", { name: t.expiryDays({ days }) }));
    await expect(trigger).toHaveTextContent(t.expiryDays({ days }));
    await waitForExpiryClosure({ list: firstList, trigger, label: t.expiryLabel() });
    await userEvent.click(trigger);
    const secondList = await body.findByRole("listbox", { name: t.expiryLabel() });
    await waitFor(() => expect(secondList).toBeVisible());
    await userEvent.click(within(secondList).getByRole("option", { name: t.expiryNever() }));
    await expect(trigger).toHaveTextContent(t.expiryNever());
    await waitForExpiryClosure({ list: secondList, trigger, label: t.expiryLabel() });
    await userEvent.keyboard("{ArrowDown}");
    const openList = await body.findByRole("listbox", { name: t.expiryLabel() });
    await waitFor(() => expect(openList).toBeVisible());
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(within(openList).getByRole("option", { name: t.expiryNever(), selected: true })).toBeVisible();
  },
};

/** @aiPurpose Show the immutable expiry control during pending issuance. @aiUsage Native disabled state is asserted without a fabricated pending transport. */
export const Disabled: Story = {
  args: { disabled: true },
  async play({ canvasElement }) {
    await expect(within(canvasElement).getByRole("combobox")).toBeDisabled();
  },
};

function ExpiryField({ disabled = false }: { disabled?: boolean }) {
  const t = useMessages(clientSettingsApiKeysMessages);
  const form = useForm<{ expiresInDays: number | undefined }>({ defaultValues: { expiresInDays: undefined } });
  return <Form {...form}><FormField control={form.control} name="expiresInDays" render={({ field }) => <FormItem>
    <FormLabel>{t.expiryLabel()}</FormLabel>
    <ApiKeyExpirySelect value={field.value} onChange={field.onChange} disabled={disabled} label={t.expiryLabel()} neverLabel={t.expiryNever()} formatDays={(days) => t.expiryDays({ days })} />
  </FormItem>} /></Form>;
}

async function waitForExpiryClosure({ list, trigger, label }: { list: HTMLElement; trigger: HTMLElement; label: string }) {
  const popup = list.parentElement;
  const positioner = popup?.parentElement;
  const view = list.ownerDocument.defaultView;
  try {
    // Base UI caches focused Select content; completed closure hides its Positioner.
    await waitFor(async () => {
      await expect(trigger).toHaveAttribute("aria-expanded", "false");
      await expect(within(list.ownerDocument.body).queryByRole("listbox", { name: label })).not.toBeInTheDocument();
      await expect(list).not.toBeVisible();
      await expect(positioner).toHaveAttribute("hidden");
      await expect(positioner && view ? view.getComputedStyle(positioner).pointerEvents : null).toBe("none");
      await expect(trigger).toHaveFocus();
    });
  } catch (cause) {
    const style = popup && view ? view.getComputedStyle(popup) : null;
    const activeElement = list.ownerDocument.activeElement;
    const state = {
      triggerExpanded: trigger.getAttribute("aria-expanded"),
      triggerFocused: activeElement === trigger,
      activeElement: activeElement ? {
        tag: activeElement.tagName,
        role: activeElement.getAttribute("role"),
        name: activeElement.getAttribute("aria-label"),
        labelledBy: activeElement.getAttribute("aria-labelledby"),
        text: activeElement.textContent,
      } : null,
      elements: Object.entries({ list, popup, positioner }).map(([kind, element]) => {
        const computed = element && view ? view.getComputedStyle(element) : null;
        return {
          kind,
          connected: element?.isConnected,
          visible: element?.checkVisibility(),
          hidden: element?.hidden,
          attributes: element ? Object.fromEntries(Array.from(element.attributes, (attribute) => [attribute.name, attribute.value])) : null,
          display: computed?.display,
          visibility: computed?.visibility,
          opacity: computed?.opacity,
          pointerEvents: computed?.pointerEvents,
        };
      }),
      animationName: style?.animationName,
      animationDuration: style?.animationDuration,
      animationFillMode: style?.animationFillMode,
      animations: popup?.getAnimations().map((animation) => ({
        playState: animation.playState,
        pending: animation.pending,
        currentTime: String(animation.currentTime),
        timing: animation.effect?.getComputedTiming(),
      })),
    };
    console.error("Expiry popup closure failure state:", JSON.stringify(state));
    throw cause;
  }
}
