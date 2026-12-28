/** @aiPurpose Keep navigation previews independent of account writes and Worker bindings. */
import { fn } from "storybook/test";
import type * as Actions from "@xsaas/app/generated/actions/preferences.ts";

export const setUserLocaleAction = fn<typeof Actions.setUserLocaleAction>().mockResolvedValue({ data: { success: true } });
