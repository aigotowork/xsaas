/** A scoped, app-owned message tree, including raw string-array leaves. */
export interface MessageTree {
  [key: string]: string | string[] | MessageTree;
}

/** Own resource imports and their inert cache for exactly one application catalog. */
export function createMessageResources<Locale extends string>({ namespaces, loaders }: {
  namespaces: readonly string[];
  loaders: Readonly<Record<Locale, Readonly<Record<string, () => Promise<MessageTree>>>>>;
}) {
  const resources = new Map<Locale, Map<string, Promise<MessageTree>>>();

  async function loadMessageNamespaces({ locale, namespaces: requested }: {
    locale: Locale;
    namespaces: readonly string[];
  }): Promise<MessageTree> {
    const selected = new Set(requested.flatMap(resourceNamespacesFor));
    const loaded = await Promise.all([...selected].map((namespace) => loadResource({ locale, namespace })));
    const messages: MessageTree = {};
    for (const resource of loaded) {
      mergeResource({ target: messages, source: resource });
    }
    return messages;
  }

  function resourceNamespacesFor(namespace: string): readonly string[] {
    const descendants = namespaces.filter((resource) => !namespace || resource === namespace || resource.startsWith(`${namespace}.`));
    if (descendants.length > 0 || !namespace) {
      return descendants;
    }
    const ancestor = namespaces.filter((resource) => namespace.startsWith(`${resource}.`))
      .sort((first, second) => second.length - first.length)[0];
    return ancestor ? [ancestor] : [];
  }

  function loadResource({ locale, namespace }: { locale: Locale; namespace: string }): Promise<MessageTree> {
    let forLocale = resources.get(locale);
    if (!forLocale) {
      forLocale = new Map();
      resources.set(locale, forLocale);
    }
    const pending = forLocale.get(namespace);
    if (pending) {
      return pending;
    }
    const cache = forLocale;
    const loaded = Promise.resolve().then(() => loaders[locale][namespace]()).catch((error: unknown) => {
      cache.delete(namespace);
      throw error;
    });
    cache.set(namespace, loaded);
    return loaded;
  }

  return { loadMessageNamespaces };
}

function mergeResource({ target, source }: { target: MessageTree; source: MessageTree }): void {
  for (const [key, value] of Object.entries(source)) {
    if (typeof value === "object" && !Array.isArray(value)) {
      const into = (target[key] ??= {}) as MessageTree;
      mergeResource({ target: into, source: value });
    } else {
      target[key] = value;
    }
  }
}
