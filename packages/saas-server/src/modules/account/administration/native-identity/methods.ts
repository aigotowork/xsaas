/** @aiPurpose Distinguish installed login methods from current channel availability. */
import type { AuthProvider } from "@xsaas/app/config/contracts.ts";
import type { AdminAccountMethodFact, AdminAuthenticationMethod } from "./contracts";

/** @aiPurpose Combine credential presence with safe configured provider metadata. @aiUsage Availability describes a channel, while verification/suspension remain separate account facts. */
export function selectAdminAuthenticationMethods({ accounts, providers, passkeyCount }: {
  accounts: AdminAccountMethodFact[];
  providers: readonly AuthProvider[];
  passkeyCount: number;
}): AdminAuthenticationMethod[] {
  const providerIds = new Set([
    "google", "github", ...providers.map((provider) => provider.id),
    ...accounts.filter((account) => account.providerId !== "credential").map((account) => account.providerId),
  ]);
  const externalMethods: AdminAuthenticationMethod[] = [...providerIds].map((id) => {
    const provider = providers.find((entry) => entry.id === id);
    return {
      id, kind: "provider", name: provider?.name ?? (id === "google" ? "Google" : id === "github" ? "GitHub" : id),
      providerType: provider?.type ?? (id === "google" || id === "github" ? "social" : null),
      count: accounts.filter((account) => account.providerId === id).length,
      available: provider !== undefined,
    };
  });
  return [
    { id: "credential", kind: "password", name: null, providerType: null,
      count: accounts.some((account) => account.providerId === "credential" && account.passwordSet) ? 1 : 0, available: true },
    ...externalMethods,
    { id: "passkey", kind: "passkey", name: null, providerType: null, count: passkeyCount, available: true },
  ];
}
