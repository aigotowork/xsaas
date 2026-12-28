import { repositoryBoundariesRule } from "./repository-boundaries.js"
import { workspaceBoundariesRule } from "./workspace-boundaries.js"
import { noAppImportsInCoreRule } from "./no-app-imports-in-core.js"
import { noDomainImportsInDesignSystemRule } from "./no-domain-imports-in-design-system.js"
import { noRuntimeImportsInContractsRule } from "./no-runtime-imports-in-contracts.js"
import { noServerCapabilitiesInClientRule } from "./no-server-capabilities-in-client.js"
import { moduleIndexExportsOnlyRule } from "./modules/index-exports-only.js"
import { moduleContractsDeclarationsOnlyRule } from "./modules/contracts-declarations-only.js"
import { modulePublicEntryImportsRule } from "./modules/public-entry-imports.js"

// Isolated CLI tests and audits use the same rule objects as the controller registry.
const architecturePlugin = {
  meta: { name: "project" },
  rules: {
    "repository-boundaries": repositoryBoundariesRule,
    "workspace-boundaries": workspaceBoundariesRule,
    "module-index-exports-only": moduleIndexExportsOnlyRule,
    "module-contracts-declarations-only": moduleContractsDeclarationsOnlyRule,
    "module-public-entry-imports": modulePublicEntryImportsRule,
    "no-app-imports-in-core": noAppImportsInCoreRule,
    "no-domain-imports-in-design-system": noDomainImportsInDesignSystemRule,
    "no-runtime-imports-in-contracts": noRuntimeImportsInContractsRule,
    "no-server-capabilities-in-client": noServerCapabilitiesInClientRule,
  },
}

export default architecturePlugin
