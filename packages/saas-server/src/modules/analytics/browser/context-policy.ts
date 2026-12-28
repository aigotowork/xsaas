/** @aiPurpose Keep committed anonymous authentication facts valid while isolating later account changes. */

/**
 * @aiPurpose Choose context retention for an application-observed account transition.
 * @aiUsage A trusted Web auth boundary binds anonymous context server-side; browser IDs never authorize binding.
 */
export function selectBrowserAccountTransition({ previousAccount, nextAccount }: {
  previousAccount: string | null;
  nextAccount: string | null;
}): "retain" | "bind" | "revoke" {
  if (previousAccount === nextAccount) {
    return "retain";
  }
  return previousAccount === null ? "bind" : "revoke";
}
