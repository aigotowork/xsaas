import { describe, expect, test, vi } from "vitest";

import { createMessageResources } from "./message-resources.ts";

describe("application message resource isolation", () => {
  test("products sharing locale and namespace identities never share message values or caches", async () => {
    const firstLoader = vi.fn(async () => ({ Client: { Common: { title: "First product" } } }));
    const secondLoader = vi.fn(async () => ({ Client: { Common: { title: "Second product" } } }));
    const first = createMessageResources({ namespaces: ["Client.Common"], loaders: { fr: { "Client.Common": firstLoader } } });
    const second = createMessageResources({ namespaces: ["Client.Common"], loaders: { fr: { "Client.Common": secondLoader } } });
    const [firstMessages, secondMessages] = await Promise.all([
      first.loadMessageNamespaces({ locale: "fr", namespaces: ["Client.Common"] }),
      second.loadMessageNamespaces({ locale: "fr", namespaces: ["Client.Common"] }),
    ]);

    expect(firstMessages).toEqual({ Client: { Common: { title: "First product" } } });
    expect(secondMessages).toEqual({ Client: { Common: { title: "Second product" } } });
    expect(firstLoader).toHaveBeenCalledOnce();
    expect(secondLoader).toHaveBeenCalledOnce();
  });

  test("deduplicates overlapping requests and concurrent cold loads per locale", async () => {
    const common = vi.fn(async () => ({ Client: { Common: { cancel: "Annuler" } } }));
    const detail = vi.fn(async () => ({ Client: { Detail: { title: "Détail" } } }));
    const otherLocale = vi.fn(async () => ({ Client: { Common: { cancel: "إلغاء" } } }));
    const resources = createMessageResources({
      namespaces: ["Client.Common", "Client.Detail"],
      loaders: { fr: { "Client.Common": common, "Client.Detail": detail }, ar: { "Client.Common": otherLocale, "Client.Detail": detail } },
    });

    const [first, second, other] = await Promise.all([
      resources.loadMessageNamespaces({ locale: "fr", namespaces: ["Client.Common", "Client.Common"] }),
      resources.loadMessageNamespaces({ locale: "fr", namespaces: ["Client.Common.cancel"] }),
      resources.loadMessageNamespaces({ locale: "ar", namespaces: ["Client.Common"] }),
    ]);

    expect(first).toEqual(second);
    expect(other).not.toEqual(first);
    expect(common).toHaveBeenCalledOnce();
    expect(otherLocale).toHaveBeenCalledOnce();
    expect(detail).not.toHaveBeenCalled();
  });

  test("a failed import is retried without invalidating successful resources", async () => {
    const common = vi.fn(async () => ({ Client: { Common: { cancel: "Annuler" } } }));
    const detail = vi.fn().mockRejectedValueOnce(new Error("transient import failure"))
      .mockResolvedValue({ Client: { Detail: { title: "Détail" } } });
    const resources = createMessageResources({ namespaces: ["Client.Common", "Client.Detail"], loaders: { fr: { "Client.Common": common, "Client.Detail": detail } } });

    await expect(resources.loadMessageNamespaces({ locale: "fr", namespaces: ["Client"] })).rejects.toThrow("transient import failure");
    await expect(resources.loadMessageNamespaces({ locale: "fr", namespaces: ["Client"] })).resolves.toEqual({ Client: { Common: { cancel: "Annuler" }, Detail: { title: "Détail" } } });
    expect(common).toHaveBeenCalledOnce();
    expect(detail).toHaveBeenCalledTimes(2);
  });

  test("an empty scope evaluates no resource and returns no messages", async () => {
    const loader = vi.fn(async () => ({ Client: { Common: { cancel: "Annuler" } } }));
    const resources = createMessageResources({ namespaces: ["Client.Common"], loaders: { fr: { "Client.Common": loader } } });

    await expect(resources.loadMessageNamespaces({ locale: "fr", namespaces: [] })).resolves.toEqual({});
    expect(loader).not.toHaveBeenCalled();
  });
});
