/** @aiPurpose Keep initial convenience slots linked to the canonical, purpose-based icon bindings. */
import { AddIcon } from "./icons/actions";
import { CompleteIcon } from "./icons/feedback";

/** @aiPurpose Expose initial action and feedback definitions without duplicating physical bindings.
 * @aiUsage Resolve with an explicit host theme; use narrow family imports for component consumers. */
export const iconAssets = { add: AddIcon.asset, confirm: CompleteIcon.asset } as const;
