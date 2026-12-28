/** @aiPurpose Demonstrate unchanged-name protection, required validation and persisted rename results. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, mocked, userEvent, waitFor, within } from "storybook/test";
import { Toaster, toast } from "sonner";
import { updateTeamAction } from "@xsaas/app/generated/browser/teams.ts";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientDashboardTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { RenameTeamModal } from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/_components/rename-team-modal.tsx";

const meta = {
  title: "Workspace/Teams/Rename team",
  component: RenameTeamModal,
  args: { teamId: "team-fixture", currentName: "Research workspace", trigger: <Button /> },
  loaders: [async ({ globals }) => {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    return { teams: await getMessages({ locale, module: clientDashboardTeamsMessages }) };
  }],
  render: (args, { loaded }) => <RenameTeamModal {...args} trigger={<Button>{loaded.teams.renameTeam()}</Button>} />,
  decorators: [(Story) => <><Story /><Toaster /></>],
  beforeEach() {
    mocked(updateTeamAction).mockReset();
    return () => toast.dismiss();
  },
  parameters: { docs: { description: { component: "Renaming changes the display name while the team's slug stays stable. Unchanged names cannot submit; required-name validation stays associated with its field. The successful fixture returns the persisted name, which is used when reopening. Actions and refresh are simulated." } } },
} satisfies Meta<typeof RenameTeamModal>;

export default meta;
type Story = StoryObj<typeof meta>;

export const RequiredName: Story = {
  async play({ args, canvasElement, loaded }) {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(canvasElement).getByRole("button"));
    const dialog = await body.findByRole("dialog");
    const name = within(dialog).getByRole("textbox", { name: loaded.teams.renameNameLabel() });
    const submit = within(dialog).getByRole("button", { name: loaded.teams.renameTeam() });
    await expect(name).toHaveValue(args.currentName);
    await expect(submit).toBeDisabled();
    await userEvent.clear(name);
    await userEvent.click(submit);
    await waitFor(() => expect(name).toHaveAttribute("aria-invalid", "true"));
    await expect(name).toHaveAccessibleDescription();
    await expect(updateTeamAction).not.toHaveBeenCalled();
  },
};

export const PersistedNameOnReopen: Story = {
  async play({ args, canvasElement, loaded }) {
    const persistedName = "Field research workspace";
    mocked(updateTeamAction).mockResolvedValue({ data: { id: args.teamId, name: persistedName, slug: "research-workspace", description: null, avatarUrl: null, kind: "shared", role: { id: "owner", name: "owner" } } });
    const body = within(canvasElement.ownerDocument.body);
    const trigger = within(canvasElement).getByRole("button");
    await userEvent.click(trigger);
    const dialog = await body.findByRole("dialog");
    await userEvent.clear(within(dialog).getByRole("textbox"));
    await userEvent.type(within(dialog).getByRole("textbox"), persistedName);
    await userEvent.click(within(dialog).getByRole("button", { name: loaded.teams.renameTeam() }));
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
    await expect(updateTeamAction).toHaveBeenCalledWith({ params: { teamId: args.teamId }, body: { name: persistedName } });
    await userEvent.click(trigger);
    await expect(within(await body.findByRole("dialog")).getByRole("textbox")).toHaveValue(persistedName);
  },
};
