import { expect, test, vi } from "vitest";

import { localizedCmsLabel } from "./localized-label";

test("localizes template labels and leaves a fork's configured labels intact", () => {
  const translate = vi.fn((key: string) => `translated:${key}`);

  expect(localizedCmsLabel({ label: "Docs Navigation", translate })).toBe("translated:docsNavigation");
  expect(localizedCmsLabel({ label: "Excerpt", translate })).toBe("translated:excerpt");
  translate.mockClear();
  expect(localizedCmsLabel({ label: "Customer Handbook", translate })).toBe("Customer Handbook");
  expect(translate).not.toHaveBeenCalled();
});
