import { exampleContract } from "@xsaas/app/contracts/library.ts";
import { workspaceLibraryContract, adminLibraryContract } from "@xsaas/app/contracts/workspace-library.ts";
import { passwordIdentityContract } from "@xsaas/saas-server/contracts/browser/password-identity.ts";
import { workspaceSelectionContract } from "@xsaas/saas-server/contracts/browser/workspace-selection.ts";
import { bootstrapContract } from "@xsaas/saas-server/contracts/browser/bootstrap.ts";
import { preferencesContract } from "@xsaas/saas-server/contracts/browser/preferences.ts";

export const publicContractDomains = {
  library: { contract: exampleContract,
    contractSource: { module: "@xsaas/app/contracts/library.ts", export: "exampleContract" },
    module: "@xsaas/app/server/operations.ts", router: "exampleRouter",
    createContext: { module: "@xsaas/app/server/composition.ts", export: "createExampleOperationContext" },
  },
} as const;
export const publicContract = exampleContract;
export const adminContractDomains = {};
export const adminContract = {};
export const browserContractDomains = {
  identity: {
    contract: passwordIdentityContract,
    contractSource: { module: "@xsaas/saas-server/contracts/browser/password-identity.ts", export: "passwordIdentityContract" },
    module: "@xsaas/saas-server/runtime/http/browser/operations/password-identity.ts", router: "passwordIdentityRouter",
    contextProviders: {
      auth: { module: "@xsaas/saas-server/composition/identity/auth.ts", export: "createApplicationAuth" },
      authActions: { module: "@xsaas/saas-server/runtime/http/browser/operation-auth.ts", export: "createOperationAuthActions", withOperation: true },
    },
  },
  workspaces: {
    contract: workspaceSelectionContract,
    contractSource: { module: "@xsaas/saas-server/contracts/browser/workspace-selection.ts", export: "workspaceSelectionContract" },
    module: "@xsaas/saas-server/runtime/http/browser/operations/workspace-selection.ts", router: "workspaceSelectionRouter",
    contextProviders: { teamSelection: { module: "@xsaas/saas-server/composition/teams/selection.ts", export: "createApplicationTeamSelection" } },
  },
  bootstrap: {
    contract: bootstrapContract,
    contractSource: { module: "@xsaas/saas-server/contracts/browser/bootstrap.ts", export: "bootstrapContract" },
    module: "@xsaas/saas-server/runtime/http/browser/bootstrap.ts", router: "bootstrapRouter",
    createContext: { module: "@xsaas/saas-server/composition/browser-bootstrap.ts", export: "createApplicationBrowserBootstrapContext" },
  },
  preferences: {
    contract: preferencesContract,
    contractSource: { module: "@xsaas/saas-server/contracts/browser/preferences.ts", export: "preferencesContract" },
    module: "@xsaas/saas-server/runtime/http/browser/operations/preferences.ts", router: "preferencesRouter",
    contextProviders: { account: { module: "@xsaas/saas-server/composition/identity/locale.ts", export: "createApplicationLocalePreference" } },
  },
  "workspace-library": {
    contract: workspaceLibraryContract,
    contractSource: { module: "@xsaas/app/contracts/workspace-library.ts", export: "workspaceLibraryContract" },
    module: "@xsaas/app/server/workspace-operations.ts", router: "workspaceLibraryRouter",
    createContext: { module: "@xsaas/app/server/workspace-composition.ts", export: "createExampleWorkspaceContext", withOperation: true },
  },
  "admin-library": {
    contract: adminLibraryContract,
    contractSource: { module: "@xsaas/app/contracts/workspace-library.ts", export: "adminLibraryContract" },
    module: "@xsaas/app/server/workspace-operations.ts", router: "adminLibraryRouter",
    createContext: { module: "@xsaas/app/server/workspace-composition.ts", export: "createExampleLibraryAdministrationContext", withOperation: true },
  },
} as const;

