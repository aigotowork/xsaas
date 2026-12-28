/** @aiPurpose Exercise team creation's real schema, retained server refusal and in-flight submit protection. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, mocked, userEvent, waitFor, within } from "storybook/test";
import { Toaster, toast } from "sonner";
import { createTeamAction } from "@xsaas/app/generated/browser/teams.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientDashboardTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { CreateTeamForm } from "@xsaas/saas-client/features/dashboard/teams/create/_components/create-team-form.tsx";

const meta = {
  title: "Workspace/Teams/Create team",
  component: CreateTeamForm,
  decorators: [(Story) => <div className="mx-auto max-w-lg p-6"><Story /><Toaster /></div>],
  loaders: [async ({ globals }) => {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    return { teams: await getMessages({ locale, module: clientDashboardTeamsMessages }) };
  }],
  beforeEach() {
    mocked(createTeamAction).mockReset();
    return () => toast.dismiss();
  },
  parameters: { docs: { description: { component: "A shared-team creation form uses the authoritative name/description schema. Validation and service refusal preserve user input; an in-flight request disables repeat submission. The mock never creates a tenant. Success performs a full document navigation and remains an application journey boundary, not a claimed Storybook persistence check." } } },
} satisfies Meta<typeof CreateTeamForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const RequiredName: Story = {
  async play({ canvasElement, loaded }) {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: loaded.teams.createTeam() }));
    const name = canvas.getByRole("textbox", { name: loaded.teams.formNameLabel() });
    await waitFor(() => expect(name).toHaveAttribute("aria-invalid", "true"));
    await expect(name).toHaveAccessibleDescription();
    await expect(createTeamAction).not.toHaveBeenCalled();
  },
};

export const PendingThenRefused: Story = {
  async play({ canvasElement, loaded }) {
    const request = Promise.withResolvers<Awaited<ReturnType<typeof createTeamAction>>>();
    mocked(createTeamAction).mockReturnValueOnce(request.promise);
    const canvas = within(canvasElement);
    const name = canvas.getByRole("textbox", { name: loaded.teams.formNameLabel() });
    const description = canvas.getByRole("textbox", { name: loaded.teams.formDescriptionLabel() });
    await userEvent.type(name, "Research workspace");
    await userEvent.type(description, "Shared research planning");
    const submit = canvas.getByRole("button", { name: loaded.teams.createTeam() });
    try {
      await userEvent.click(submit);
      await waitFor(() => expect(submit).toBeDisabled());
      await expect(createTeamAction).toHaveBeenCalledTimes(1);
    } finally {
      request.resolve({ serverError: { code: "SERVICE_UNAVAILABLE", message: loaded.teams.toastCreateError() } });
    }
    await waitFor(() => expect(submit).toBeEnabled());
    await expect(name).toHaveValue("Research workspace");
    await expect(description).toHaveValue("Shared research planning");
    await expect(createTeamAction).toHaveBeenCalledWith({ body: { name: "Research workspace", description: "Shared research planning" } });
    await expect(await within(canvasElement.ownerDocument.body).findByText(loaded.teams.toastCreateError())).toBeVisible();
  },
};
