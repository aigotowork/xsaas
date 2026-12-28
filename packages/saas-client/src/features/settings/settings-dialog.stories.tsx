/** @aiPurpose Verify product profile validation through real UI dialog/form composition and keyboard focus. */
"use client";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { NAME_MAX_LENGTH, NAME_MIN_LENGTH } from "@xsaas/app/config/constants.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientCommonMessages, clientSettingsProfileMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { userSettingsSchema, type UserSettingsSchema } from "@xsaas/saas-server/modules/identity/schemas/settings.schema.ts";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@xsaas/ui/components/forms/form.tsx";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@xsaas/ui/components/overlays/dialog.tsx";

const meta = {
  title: "Design system/Overlays/Dialog form",
  component: DialogForm,
  parameters: { docs: { description: { component: "Representative composition of the production Dialog, Form, Input and Button primitives. Uses existing profile/validation catalogs and settings schema. Submission is local validation only; no profile mutation or service call occurs." } } },
} satisfies Meta<typeof DialogForm>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * @aiPurpose Scan an open invalid form after proving modal focus trapping and restoration.
 * @aiUsage Run through the normal desktop/mobile Storybook gate; the form has no persistence.
 */
export const ValidationError: Story = {
  tags: ["interaction"],
  async play({ canvasElement, globals, step }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const [profile, common, validation] = await Promise.all([
      getMessages({ locale, module: clientSettingsProfileMessages }),
      getMessages({ locale, module: clientCommonMessages }),
      getMessages({ locale, module: clientValidationMessages }),
    ]);
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const trigger = canvas.getByRole("button", { name: profile.cardTitle() });
    await step("Open by keyboard and keep focus inside the dialog", async () => {
      await userEvent.tab();
      await expect(trigger).toHaveFocus();
      await userEvent.keyboard("{Enter}");
      const dialog = await body.findByRole("dialog", { name: profile.cardTitle() });
      const firstName = within(dialog).getByRole("textbox", { name: profile.firstNameLabel() });
      await waitFor(() => expect(firstName).toHaveFocus());
      await expect(dialog).toHaveAccessibleDescription(profile.cardDescription());
      await userEvent.tab({ shift: true });
      await waitFor(() => expect(within(dialog).getByRole("button", { name: common.close() })).toHaveFocus());
      await userEvent.tab();
      await waitFor(() => expect(firstName).toHaveFocus());
    });
    await step("Validate the empty field and expose its associated error", async () => {
      await userEvent.keyboard("{Enter}");
      const dialog = body.getByRole("dialog", { name: profile.cardTitle() });
      const firstName = within(dialog).getByRole("textbox", { name: profile.firstNameLabel() });
      await waitFor(() => expect(firstName).toHaveAttribute("aria-invalid", "true"));
      await expect(firstName).toHaveFocus();
      await expect(firstName).toHaveAccessibleDescription(`${profile.cardDescription()} ${validation.minLength({ min: NAME_MIN_LENGTH })}`);
    });
    await step("Restore trigger focus on Escape and reopen the error state for scanning", async () => {
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
      await waitFor(() => expect(trigger).toHaveFocus());
      await userEvent.keyboard("{Enter}");
      const dialog = await body.findByRole("dialog", { name: profile.cardTitle() });
      await expect(within(dialog).getByRole("textbox", { name: profile.firstNameLabel() })).toHaveAttribute("aria-invalid", "true");
      await waitFor(async () => {
        const box = dialog.getBoundingClientRect();
        await expect(box.left).toBeGreaterThanOrEqual(0);
        await expect(box.right).toBeLessThanOrEqual(canvasElement.ownerDocument.documentElement.clientWidth);
      });
    });
  },
};

/**
 * @aiPurpose Verify the same open validation state using dark tokens, including portal contents.
 * @aiUsage Reuses the keyboard/error scenario with the shared dark theme environment.
 */
export const DarkValidationError: Story = { ...ValidationError, globals: { theme: "dark" } };

function DialogForm() {
  const profile = useMessages(clientSettingsProfileMessages);
  const common = useMessages(clientCommonMessages);
  const form = useForm<UserSettingsSchema>({
    resolver: zodResolver(userSettingsSchema),
    defaultValues: { firstName: "", lastName: "x".repeat(NAME_MIN_LENGTH) },
  });

  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" />}>{profile.cardTitle()}</DialogTrigger>
      <DialogContent closeLabel={common.close()}>
        <DialogHeader>
          <DialogTitle>{profile.cardTitle()}</DialogTitle>
          <DialogDescription>{profile.cardDescription()}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form method="post" noValidate onSubmit={form.handleSubmit(() => undefined)} className="flex flex-col gap-4">
            <FormField control={form.control} name="firstName" render={({ field }) => (
              <FormItem>
                <FormLabel>{profile.firstNameLabel()}</FormLabel>
                <FormControl><Input {...field} autoComplete="given-name" maxLength={NAME_MAX_LENGTH} /></FormControl>
                <FormDescription>{profile.cardDescription()}</FormDescription>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="lastName" render={({ field }) => (
              <FormItem>
                <FormLabel>{profile.lastNameLabel()}</FormLabel>
                <FormControl><Input {...field} autoComplete="family-name" maxLength={NAME_MAX_LENGTH} /></FormControl>
                <FormDescription>{profile.cardDescription()}</FormDescription>
                <FormMessage />
              </FormItem>
            )} />
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>{common.cancel()}</DialogClose>
              <Button type="submit">{profile.saveButton()}</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
