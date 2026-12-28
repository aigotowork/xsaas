/** @aiPurpose Preserve native media pagination and its independent failed-read boundary. */
import type { ComponentProps } from "react";
import type { MediaTable } from "./media-table";
import { QueryClient } from "@tanstack/react-query";
import { beforeEach, expect, test, vi } from "vitest";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { renderAdmin } from "../../../../testing/render-admin.fixture";
import { MediaListTable } from "./media-list-table";

vi.mock("@xsaas/app/generated/browser/client.ts", () => ({ browserActionClient: { listCmsMedia: vi.fn() } }));
const table = vi.hoisted(() => vi.fn<(_: ComponentProps<typeof MediaTable>) => null>(() => null));
vi.mock("./media-table", () => ({ MediaTable: table }));

beforeEach(() => {
  vi.clearAllMocks();
  useSessionStore.getState().clearSession();
});

test("passes the selected page's native rows, usage and totals to the table", async () => {
  const data = { media: [], pagination: { page: 2, limit: 20, total: 21, pages: 2 } };
  vi.mocked(browserActionClient.listCmsMedia).mockResolvedValueOnce(data);
  const queryClient = new QueryClient();
  await queryClient.fetchQuery({ queryKey: ["admin", "anonymous", DEFAULT_LOCALE, "cms-media", 2],
    queryFn: ({ signal }) => browserActionClient.listCmsMedia({ page: 2, limit: 20 }, { signal })
      .then((value) => ({ data: value, serverError: null })) });
  await renderAdmin({ children: <MediaListTable page={2} />, queryClient });
  expect(table.mock.calls[0][0]).toMatchObject(data);
  expect(browserActionClient.listCmsMedia).toHaveBeenCalledExactlyOnceWith({ page: 2, limit: 20 }, { signal: expect.any(AbortSignal) });
  queryClient.clear();
});

test("an independently unavailable media read stays out of the table", async () => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(["admin", "anonymous", DEFAULT_LOCALE, "cms-media", 1], { data: null, serverError: { message: "Storage unavailable" } });
  const html = await renderAdmin({ children: <MediaListTable page={1} />, queryClient });
  expect(table).not.toHaveBeenCalled();
  expect(html).toContain('role="alert"');
  queryClient.clear();
});
