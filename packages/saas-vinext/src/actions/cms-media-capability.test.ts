import { fixtureRouterClient } from "../../../../tests/fixtures/contract-action-implementation.ts";
import { afterEach, describe, expect, test, vi } from "vitest";

import { collectionSlugs } from "@xsaas/app/config/cms-collections.ts";
import { getCmsImagePublicUrl } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { createApplicationCmsImageUploader, createApplicationCmsMediaService } from "@xsaas/saas-server/composition/cms/media/library.ts";

const { capability, getDBMock, getCloudflareContextMock, requireAdminMock, putMock, withRateLimitMock } = vi.hoisted(() => ({
  capability: { enabled: true },
  getDBMock: vi.fn(),
  getCloudflareContextMock: vi.fn(),
  requireAdminMock: vi.fn(),
  putMock: vi.fn(async (__key: string, __body: ArrayBuffer, __options: unknown) => undefined),
  withRateLimitMock: vi.fn((run: () => unknown) => run()),
}));

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/app/config/cms.ts", () => ({
  get CMS_ENABLED() {
    return capability.enabled;
  },
}));
vi.mock("@xsaas/saas-cloudflare/database/index.ts", () => ({ getDB: getDBMock }));
vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => ({ requireAdmin: requireAdminMock }));
vi.mock("@xsaas/saas-cloudflare/runtime/cloudflare-context.ts", () => ({ getCloudflareContext: getCloudflareContextMock }));
vi.mock("@xsaas/saas-cloudflare/runtime/with-rate-limit.ts", () => ({
  withRateLimit: withRateLimitMock,
  RATE_LIMITS: { UPLOAD: {} },
}));
vi.mock("@xsaas/saas-vinext/actions/safe-action.ts", () => {
  const actionClient = {
    metadata() {
      return actionClient;
    },
    inputSchema() {
      return actionClient;
    },
    action: (handler: (args: { parsedInput: unknown }) => unknown) =>
      (input: unknown) => handler({ parsedInput: input }),
  };
  return { actionClient };
});

vi.mock("@xsaas/saas-server/composition/cms/media/library.ts", async () => {
  const [{ createCmsImageUploader }, { createCmsMediaRepo }] = await Promise.all([
    import("@xsaas/saas-server/modules/cms/media/upload.ts"), import("@xsaas/saas-server/modules/cms/repository/index.ts"),
  ]);
  return {
    createApplicationCmsMediaService: () => ({
      listCmsMediaForPicker: () => {
        getDBMock();
        return Promise.resolve({ media: [], page: 1, limit: 10 });
      },
    }),
    createApplicationCmsImageUploader: () => createCmsImageUploader({
      store: createCmsMediaRepo({ db: getDBMock }), now: () => new Date(0), randomId: () => "upload-id",
      objects: {
        isConfigured() { return Boolean(getCloudflareContextMock()?.env?.R2_BUCKET); }, delete: async () => {},
        put: ({ key, body, contentType, metadata }) => putMock(key, body, { httpMetadata: { contentType, cacheControl: "public, max-age=31536000, immutable" }, customMetadata: metadata }),
      },
    }),
  };
});

vi.mock("@orpc/server", async () => {
  const actual = await vi.importActual<typeof import("@orpc/server")>("@orpc/server");
  const { actionClient } = await import("@xsaas/saas-vinext/actions/safe-action.ts");
  const { mockContractImplementation } = await import("../../../../tests/fixtures/contract-action-implementation.ts");
  return {
    ...actual,
    implement: (contract: Parameters<typeof mockContractImplementation>[0]["contract"]) => mockContractImplementation({
      contract,
      actionClient: actionClient as unknown as Parameters<typeof mockContractImplementation>[0]["actionClient"],
      createContext: async () => {
        const { assertCmsEnabled } = await import("@xsaas/saas-server/modules/cms/configuration/index.ts");
        assertCmsEnabled();
        const { requireAdmin } = await import("@xsaas/saas-server/composition/identity/current-session.ts");
        const session = await requireAdmin();
        return { images: createApplicationCmsImageUploader(), cms: { media: createApplicationCmsMediaService() }, actorId: session.userId };
      },
    }),
  };
});

const { cmsUploadRouter } = await import("@xsaas/saas-server/runtime/http/browser/operations/cms/upload.ts");
const { cmsPickerRouter } = await import("@xsaas/saas-server/runtime/http/browser/operations/cms/picker.ts");
const { uploadImage: uploadImageAction } = fixtureRouterClient(cmsUploadRouter);
const { listCmsMediaForPicker: listCmsMediaForPickerAction } = fixtureRouterClient(cmsPickerRouter);

describe("CMS media deployment capability", () => {
  afterEach(() => {
    capability.enabled = true;
    vi.clearAllMocks();
  });

  test("a disabled upload does no rate-limit, R2, or D1 work", async () => {
    capability.enabled = false;

    await expect(uploadImageAction(imageInput())).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(requireAdminMock).not.toHaveBeenCalled();
    expect(withRateLimitMock).not.toHaveBeenCalled();
    expect(getCloudflareContextMock).not.toHaveBeenCalled();
    expect(getDBMock).not.toHaveBeenCalled();
    expect(putMock).not.toHaveBeenCalled();
  });

  test("a disabled legacy picker does not read media", async () => {
    capability.enabled = false;

    await expect(listCmsMediaForPickerAction({ page: 1, limit: 10 })).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
    });
    expect(getDBMock).not.toHaveBeenCalled();
  });

  test("an enabled upload writes the object before its media row", async () => {
    requireAdminMock.mockResolvedValue({ userId: "admin" });
    getCloudflareContextMock.mockReturnValue({ env: { R2_BUCKET: { put: putMock } } });
    const valuesMock = vi.fn(() => ({ returning: vi.fn(async () => [{ id: "media" }]) }));
    const insertMock = vi.fn(() => ({ values: valuesMock }));
    getDBMock.mockReturnValue({ insert: insertMock });
    const input = imageInput();

    const result = await uploadImageAction(input);

    expect(putMock).toHaveBeenCalledTimes(1);
    expect(putMock.mock.invocationCallOrder[0]).toBeLessThan(insertMock.mock.invocationCallOrder[0]);
    expect(valuesMock).toHaveBeenCalledWith(expect.objectContaining({
      fileName: input.file.name,
      bucketKey: putMock.mock.calls[0][0],
    }));
    expect(result).toEqual({
      success: true,
      key: putMock.mock.calls[0][0],
      url: getCmsImagePublicUrl(putMock.mock.calls[0][0]),
      mediaId: "media",
    });
  });
});

function imageInput() {
  return {
    file: new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], "image.svg", { type: "image/svg+xml" }),
    collection: collectionSlugs[0],
  };
}
