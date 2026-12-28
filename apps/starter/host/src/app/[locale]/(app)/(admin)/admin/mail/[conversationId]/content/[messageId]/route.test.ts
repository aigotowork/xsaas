import { beforeEach, expect, test, vi } from "vitest";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";

vi.mock("server-only", () => ({}));
const ports = vi.hoisted(() => ({ authorize: vi.fn(), open: vi.fn() }));
vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => ({ requireAdmin: ports.authorize }));
vi.mock("@xsaas/saas-server/composition/communications/email.ts", () => ({ createApplicationEmailService: () => ({ admin: { openEmailContent: ports.open } }) }));
const { GET } = await import("./route");

beforeEach(() => {
  ports.authorize.mockReset().mockResolvedValue({ user: { id: "admin" } });
  ports.open.mockReset();
});

test("anonymous or non-admin requests never touch content", async () => {
  ports.authorize.mockResolvedValue(null);
  const response = await download();
  expect(response.status).toBe(403);
  expect(ports.open).not.toHaveBeenCalled();
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
});

test("hostile filenames and MIME types download privately without inline rendering", async () => {
  ports.open.mockResolvedValue({ stream: new Blob(["<script>alert(1)</script>"]).stream(), contentType: "text/html", downloadName: "bad\r\n'\"name.html", bytes: 25 });
  const response = await download("?attachment=eatt_fixture");
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Type")).toBe("application/octet-stream");
  expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(response.headers.get("Content-Disposition")).toMatch(/^attachment; filename="download"; filename\*=UTF-8''/);
  expect(response.headers.get("Content-Disposition")).not.toMatch(/[\r\n]/);
  expect(ports.open).toHaveBeenCalledExactlyOnceWith({ messageId: "emsg_fixture", content: { kind: "attachment", attachmentId: "eatt_fixture" } });
});

test.each([
  { code: "EMAIL_FORBIDDEN", status: 403 }, { code: "EMAIL_NOT_FOUND", status: 404 },
  { code: "EMAIL_CONTENT_EXPIRED", status: 410 }, { code: "EMAIL_CONTENT_UNAVAILABLE", status: 503 },
])("content failure $code does not return an empty success", async ({ code, status }) => {
  ports.open.mockRejectedValue(new ActionError(code, code));
  expect((await download()).status).toBe(status);
});

function download(query = "") {
  return GET(new Request(`https://example.net/admin/mail/econ_fixture/content/emsg_fixture${query}`), {
    params: Promise.resolve({ conversationId: "econ_fixture", messageId: "emsg_fixture" }),
  });
}
