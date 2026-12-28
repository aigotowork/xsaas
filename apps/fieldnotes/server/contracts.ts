import { passwordIdentityContract } from "@xsaas/saas-server/contracts/browser/password-identity.ts";
import { registrationIdentityContract } from "@xsaas/saas-server/contracts/browser/registration-identity.ts";
import { verificationContract } from "../contracts/verification.ts";
import { bootstrapContract } from "@xsaas/saas-server/contracts/browser/bootstrap.ts";
import { preferencesContract } from "@xsaas/saas-server/contracts/browser/preferences.ts";
import { notesBrowserContract } from "../contracts/notes.ts";
import { staffContract } from "../contracts/staff.ts";

export const publicContractDomains = {};
export const publicContract = {};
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
  registration: {
    contract: registrationIdentityContract,
    contractSource: { module: "@xsaas/saas-server/contracts/browser/registration-identity.ts", export: "registrationIdentityContract" },
    module: "@xsaas/saas-server/runtime/http/browser/operations/registration-identity.ts", router: "registrationIdentityRouter",
    contextProviders: {
      authActions: { module: "@xsaas/saas-server/runtime/http/browser/operation-auth.ts", export: "createOperationAuthActions", withOperation: true },
      registration: { module: "@xsaas/saas-server/composition/identity/registration.ts", export: "createApplicationRegistrationPolicy" },
    },
  },
  verification: {
    contract: verificationContract,
    contractSource: { module: "@xsaas/app/contracts/verification.ts", export: "verificationContract" },
    module: "@xsaas/app/server/verification.ts", router: "verificationRouter",
    createContext: { module: "@xsaas/app/server/verification.ts", export: "createVerificationContext" },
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
  notes: {
    contract: notesBrowserContract,
    contractSource: { module: "@xsaas/app/contracts/notes.ts", export: "notesBrowserContract" },
    module: "@xsaas/app/server/notes/procedures.ts", router: "notesBrowserRouter",
    createContext: { module: "@xsaas/app/server/workspace-context.ts", export: "createNotesContext", withOperation: true },
  },
  staff: {
    contract: staffContract,
    contractSource: { module: "@xsaas/app/contracts/staff.ts", export: "staffContract" },
    module: "@xsaas/app/server/staff.ts", router: "staffRouter",
    createContext: { module: "@xsaas/app/server/workspace-context.ts", export: "createStaffContext", withOperation: true },
  },
} as const;
