import path from "node:path";

const identifier = /^[a-zA-Z_$][\w$]*$/;

/** Select framework effects from the same native provider declaration. */
export function contextForServerAction(binding) {
  return {
    ...binding,
    ...(binding.contextProviders ? { contextProviders: Object.fromEntries(Object.entries(binding.contextProviders).map(([key, provider]) => {
      const { serverActionFactory, ...httpProvider } = provider;
      return [key, serverActionFactory ?? httpProvider];
    })) } : {}),
  };
}

export function validateContextProvider(provider) {
  if (!validProviderReference(provider)) {
    return false;
  }
  if (![provider.withOperation, provider.async, provider.value].every((flag) => flag === undefined || flag === true)) {
    return false;
  }
  if (provider.value && [provider.member, provider.withOperation, provider.async].some(Boolean)) {
    return false;
  }
  if (provider.serverActionFactory !== undefined) {
    return provider.serverActionFactory?.serverActionFactory === undefined && validateContextProvider(provider.serverActionFactory);
  }
  return true;
}

function validProviderReference(provider) {
  if (!provider || typeof provider !== "object" || typeof provider.module !== "string" || !provider.module.startsWith("@xsaas/")
    || typeof provider.export !== "string" || !identifier.test(provider.export)
    || (provider.member !== undefined && (typeof provider.member !== "string" || !identifier.test(provider.member)))) {
    return false;
  }
  return true;
}

/** Render request factories behind domain-local module acquisition. */
export function applicationContextSources({ domains, interfaceName, typeModule, exportName, generatedRoot, surface, notice }) {
  const sources = new Map();
  // Keep the original whole-registry conflict check before splitting imports.
  providerImports(Object.values(domains));
  const entries = Object.entries(domains);
  const callbacks = entries.map(([domain, binding], index) => {
    const relative = `./contexts/${surface}/domain-${index}.ts`;
    const needsOperation = binding.createContext?.withOperation || Object.values(binding.contextProviders ?? {}).some((provider) => provider.withOperation);
    const domainImports = providerImports([binding]);
    let factoryName = "createContext";
    while (domainImports.has(factoryName)) {
      factoryName = `_${factoryName}`;
    }
    sources.set(path.join(generatedRoot, "composition", relative), [
      'import "server-only";', "", notice,
      `import type { ${interfaceName} } from ${JSON.stringify(typeModule)};`,
      ...[...domainImports].map(([name, module]) => `import { ${name} } from ${JSON.stringify(module)};`),
      "",
      `const ${factoryName} = (${contextNeedsAwait(binding) ? "async " : ""}(${needsOperation ? "{ operation }" : ""}) => ({ ${contextExpression(binding)} })) satisfies ${interfaceName}[${JSON.stringify(domain)}];`,
      `export { ${factoryName} as createContext };`,
      "",
    ].join("\n"));
    return `  ${JSON.stringify(domain)}: (${needsOperation ? "input" : ""}) => import(${JSON.stringify(relative)}).then(({ createContext }) => createContext(${needsOperation ? "input" : ""})),`;
  });
  sources.set(path.join(generatedRoot, `composition/generated-${surface}-context.ts`), [
    'import "server-only";', "", notice,
    `import type { ${interfaceName} } from ${JSON.stringify(typeModule)};`,
    "", `export const ${exportName}: ${interfaceName} = {`, ...callbacks, "};", "",
  ].join("\n"));
  return sources;
}

export function contextNeedsAwait(binding) {
  return binding.createContext?.async === true
    || Object.values(binding.contextProviders ?? {}).some((provider) => provider.async === true);
}

export function contextExpression(binding) {
  if (binding.createContext) {
    return `...${binding.createContext.async ? "await " : ""}${binding.createContext.export}(${binding.createContext.withOperation ? "{ operation }" : ""})`;
  }
  return Object.entries(binding.contextProviders).map(([field, provider]) => {
    const invocation = provider.value ? provider.export : `${provider.export}(${provider.withOperation ? "{ operation }" : ""})`;
    const reference = provider.async ? `await ${invocation}` : invocation;
    if (provider.member) {
      return `${field}: ${provider.async ? `(${reference})` : reference}.${provider.member}`;
    }
    return `${field}: ${reference}`;
  }).join(", ");
}

function providerImports(bindings) {
  const imports = new Map();
  for (const binding of bindings) {
    for (const item of [binding.createContext, ...Object.values(binding.contextProviders ?? {})].filter(Boolean)) {
      if (imports.has(item.export) && imports.get(item.export) !== item.module) {
        throw new Error(`Conflicting application provider import: ${item.export}.`);
      }
      imports.set(item.export, item.module);
    }
  }
  return imports;
}
