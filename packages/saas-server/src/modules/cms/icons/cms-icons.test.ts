import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { CMS_ICON_NAMES_PER_SET_REQUEST, CMS_ICON_SEARCH_RESULTS_PER_SET } from "@xsaas/app/config/constants.ts";
import { CMS_ICON_SET_PREFIXES } from "@xsaas/saas-server/modules/cms/policy/cms-icons.ts";

vi.mock("server-only", () => ({}));

const kvPuts: Array<{ key: string; value: string }> = [];
const kvGet = vi.fn(async () => null);



const { createCmsIconService } = await import("./cms-icons");
const { fetchIconBodies, requireIconBodies, searchIcons } = createCmsIconService({ fetchIconify: ({ path, init }) => fetch(`https://api.iconify.design${path}`, init), cache: { read: () => kvGet(), write: async ({ key, groups }) => { kvPuts.push({ key, value: JSON.stringify(groups) }); } } });

const LUCIDE_HOUSE = '<path fill="currentColor" d="M3 10l9-7l9 7"/>';

function iconNames(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `icon-${index}`);
}

function lucideDocument(names: string[]) {
  return Response.json({
    prefix: "lucide",
    width: 24,
    height: 24,
    icons: Object.fromEntries(names.map((name) => [name, { body: LUCIDE_HOUSE }])),
  });
}

function requestedNames(url: string): string[] {
  return new URL(url).searchParams.get("icons")?.split(",") ?? [];
}

beforeEach(() => {
  kvPuts.length = 0;
});

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("fetchIconBodies", () => {
  test("keeps transport errors keyed and preserves the original diagnostic log", async () => {
    const failure = new Error("connection refused");
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw failure;
    }));

    await expect(fetchIconBodies({ keys: ["lucide:house"] })).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
      message: "The icon service could not be reached.",
      messageKey: "Client.Admin.IconErrors.serviceUnreachable",
    });
    expect(errorLog).toHaveBeenCalledWith("Iconify request failed", failure);
  });

  test("distinguishes an upstream error response from a connection failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 503 })));

    await expect(fetchIconBodies({ keys: ["lucide:house"] })).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
      message: "The icon service returned an error.",
      messageKey: "Client.Admin.IconErrors.serviceError",
    });
  });

  test("one set's names split into chunked requests instead of one long query string", async () => {
    const names = iconNames(CMS_ICON_NAMES_PER_SET_REQUEST + 1);
    const fetchMock = vi.fn(async (url: string) => lucideDocument(requestedNames(url)));
    vi.stubGlobal("fetch", fetchMock);

    const bodies = await fetchIconBodies({ keys: names.map((name) => `lucide:${name}`) });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.map(([url]) => requestedNames(url).length)).toEqual([
      CMS_ICON_NAMES_PER_SET_REQUEST,
      1,
    ]);
    expect(bodies.size).toBe(names.length);
  });

  test("a name the set does not hold is absent rather than thrown", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => lucideDocument(["house"])));

    const bodies = await fetchIconBodies({ keys: ["lucide:house", "lucide:gone"] });

    expect(Array.from(bodies.keys())).toEqual(["lucide:house"]);
  });

  test("markup the sanitizer refuses never reaches a caller", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      prefix: "lucide",
      icons: { house: { body: '<path d="M3 10" onload="steal()"/>' } },
    })));

    await expect(fetchIconBodies({ keys: ["lucide:house"] })).resolves.toEqual(new Map());
  });
});

describe("requireIconBodies", () => {
  test("a key the icon service cannot answer for refuses the whole call", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => lucideDocument(["house"])));

    await expect(requireIconBodies({ keys: ["lucide:house", "lucide:gone"] })).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "We cannot use these icons: lucide:gone.",
      messageKey: "Client.Admin.IconErrors.iconsUnavailable",
      messageParams: { icons: "lucide:gone" },
    });
  });
});

describe("searchIcons", () => {
  test("the cache key covers the set list, the per-set limit, and the lowercased query", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (
      url.includes("/search?")
        ? Response.json({ icons: ["lucide:house"] })
        : lucideDocument(["house"])
    )));

    await searchIcons({ query: "House" });

    expect(kvPuts).toHaveLength(1);
    expect(kvPuts[0].key).toContain(CMS_ICON_SET_PREFIXES.join(","));
    expect(kvPuts[0].key).toContain(`|${CMS_ICON_SEARCH_RESULTS_PER_SET}|house`);
  });
});
